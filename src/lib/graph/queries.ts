import { z } from 'zod';
import { meter } from '@/lib/billing/meter';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { err, ok, type Result } from '@/lib/result';
import { withNeo4jReadSession } from './neo4j';
import type { OrgGraphProjection } from './sync';

export const NAMED_QUERY_NAMES = [
  'warm_paths',
  'neighbourhood',
  'job_req_evaluations',
  'displacement',
  'pipeline_edges',
] as const;

export type NamedGraphQueryName = (typeof NAMED_QUERY_NAMES)[number];

export const NAMED_CYPHER_QUERIES: Record<NamedGraphQueryName, string> = {
  warm_paths: `
    MATCH (f:Person {id: $founderId, org_id: $orgId})-[r1:PREVIOUSLY_EMPLOYED_AT|WORKS_AT|STUDIED_AT]->(shared)<-[r2:PREVIOUSLY_EMPLOYED_AT|WORKS_AT|STUDIED_AT]-(t:Person {org_id: $orgId})-[:WORKS_AT]->(c:Company {id: $companyId, org_id: $orgId})
    WHERE t.id <> f.id AND (shared:Company OR shared:School)
    RETURN t.id AS personId, t.name AS person, t.title AS title, labels(shared)[0] AS sharedType, shared.name AS sharedName, type(r1) AS founderRel, type(r2) AS targetRel
    LIMIT 20
  `.trim(),
  neighbourhood: `
    MATCH (c:Company {id: $companyId, org_id: $orgId})-[r]-(n)
    WHERE n.org_id = $orgId
    RETURN c.id AS companyId, type(r) AS relType, labels(n)[0] AS targetLabel, n.id AS targetId, n.name AS targetName
    LIMIT 50
  `.trim(),
  job_req_evaluations: `
    MATCH (c:Company {org_id: $orgId})-[:HAS_SIGNAL]->(s:Signal {org_id: $orgId})
    WHERE s.type = 'job_posting' AND any(kw IN $keywords WHERE toLower(s.title) CONTAINS toLower(kw))
    RETURN c.id AS companyId, c.name AS companyName, s.id AS signalId, s.title AS signalTitle, $productId AS productId
    LIMIT 30
  `.trim(),
  displacement: `
    MATCH (c:Company {org_id: $orgId})-[:USES]->(comp:Competitor {org_id: $orgId})-[:COMPETES_WITH]->(p:Product {id: $productId, org_id: $orgId})
    OPTIONAL MATCH (c)-[:HAS_SIGNAL]->(s:Signal {org_id: $orgId})
    RETURN c.id AS companyId, c.name AS companyName, comp.name AS competitorName, s.type AS signalType, s.title AS signalTitle
    LIMIT 30
  `.trim(),
  pipeline_edges: `
    MATCH (p:Product {id: $productId, org_id: $orgId})<-[r:MATCHED_TO|COMPETES_WITH]-(n)
    WHERE n.org_id = $orgId
    RETURN type(r) AS relType, labels(n)[0] AS nodeLabel, n.id AS nodeId, n.name AS nodeName
    LIMIT 50
  `.trim(),
};

const QUERY_PARAM_SCHEMAS: Record<NamedGraphQueryName, z.ZodTypeAny> = {
  warm_paths: z
    .object({
      founderId: z.string().uuid(),
      companyId: z.string().uuid(),
    })
    .strict(),
  neighbourhood: z
    .object({
      companyId: z.string().uuid(),
    })
    .strict(),
  job_req_evaluations: z
    .object({
      productId: z.string().uuid(),
      keywords: z.array(z.string().trim().min(1).max(80)).min(1).max(20),
    })
    .strict(),
  displacement: z
    .object({
      productId: z.string().uuid(),
    })
    .strict(),
  pipeline_edges: z
    .object({
      productId: z.string().uuid(),
    })
    .strict(),
};

export interface WarmPathMatch {
  personId: string;
  person: string;
  title: string | null;
  sharedType: 'Company' | 'School';
  sharedName: string;
  founderRel: string;
  targetRel: string;
  fStart: number | null;
  fEnd: number | null;
  tStart: number | null;
  tEnd: number | null;
}

export async function runNamedGraphQuery(args: {
  orgId: string;
  runId?: string;
  name: string;
  params: Record<string, unknown>;
  runner?: (cypher: string, params: Record<string, unknown>) => Promise<Record<string, unknown>[]>;
}): Promise<
  Result<{ name: NamedGraphQueryName; cypher: string; rows: Record<string, unknown>[] }, AppError>
> {
  if (!(NAMED_QUERY_NAMES as readonly string[]).includes(args.name)) {
    return err(new AppError('VALIDATION', `Unknown graph query: ${args.name}`));
  }

  const name = args.name as NamedGraphQueryName;
  const schema = QUERY_PARAM_SCHEMAS[name];
  const parsed = schema.safeParse(args.params);
  if (!parsed.success) {
    return err(new AppError('VALIDATION', `Invalid parameters for graph query: ${name}`));
  }

  const cypher = NAMED_CYPHER_QUERIES[name];
  const boundParams = { ...(parsed.data as Record<string, unknown>), orgId: args.orgId };

  let rows: Record<string, unknown>[];
  if (args.runner) {
    rows = await args.runner(cypher, boundParams);
  } else {
    const readRes = await withNeo4jReadSession(async (tx) => {
      const result = await tx.run(cypher, boundParams);
      return result.records.map((r) => r.toObject() as Record<string, unknown>);
    });
    if (!readRes.ok) return err(readRes.error);
    rows = readRes.value;
  }

  await emitAgentEvent({
    orgId: args.orgId,
    runId: args.runId,
    type: 'graph',
    message: `Graph query ${name} returned ${rows.length} row(s)`,
    data: { name, cypher, params: boundParams, rowCount: rows.length },
  });
  await meter(args.orgId, 'graph_queries_evaluated', 1, { queryName: name });

  return ok({ name, cypher, rows });
}

/**
 * Deterministic 2-hop warm-intro path finder over an OrgGraphProjection (GRA-03).
 */
export function findWarmPathsInProjection(
  projection: OrgGraphProjection,
  args: { founderId: string; companyId: string },
): WarmPathMatch[] {
  const targetPeopleIds = new Set(
    projection.worksAt.filter((e) => e.toId === args.companyId).map((e) => e.fromId),
  );
  if (targetPeopleIds.size === 0) return [];

  const peopleById = new Map(projection.people.map((p) => [p.id, p]));
  const companiesById = new Map(projection.companies.map((c) => [c.id, c]));
  const schoolsById = new Map(projection.schools.map((s) => [s.id, s]));

  const founderCompanyEdges = [
    ...projection.previouslyEmployedAt.map((e) => ({ ...e, rel: 'PREVIOUSLY_EMPLOYED_AT' })),
    ...projection.worksAt.map((e) => ({ ...e, rel: 'WORKS_AT' })),
  ].filter((e) => e.fromId === args.founderId);

  const founderSchoolEdges = projection.studiedAt
    .filter((e) => e.fromId === args.founderId)
    .map((e) => ({ ...e, rel: 'STUDIED_AT' }));

  const matches: WarmPathMatch[] = [];

  for (const fEdge of founderCompanyEdges) {
    const sharedComp = companiesById.get(fEdge.toId);
    if (!sharedComp) continue;
    const sharedName = String(sharedComp.props.name ?? '');

    for (const tEdge of [
      ...projection.previouslyEmployedAt.map((e) => ({ ...e, rel: 'PREVIOUSLY_EMPLOYED_AT' })),
      ...projection.worksAt.map((e) => ({ ...e, rel: 'WORKS_AT' })),
    ]) {
      if (tEdge.toId !== fEdge.toId || tEdge.fromId === args.founderId) continue;
      if (!targetPeopleIds.has(tEdge.fromId)) continue;
      const person = peopleById.get(tEdge.fromId);
      if (!person) continue;
      matches.push({
        personId: person.id,
        person: String(person.props.full_name ?? person.props.name ?? ''),
        title: (person.props.title as string | null) ?? null,
        sharedType: 'Company',
        sharedName,
        founderRel: fEdge.rel,
        targetRel: tEdge.rel,
        fStart: null,
        fEnd: null,
        tStart: null,
        tEnd: null,
      });
    }
  }

  for (const fEdge of founderSchoolEdges) {
    const sharedSchool = schoolsById.get(fEdge.toId);
    if (!sharedSchool) continue;
    const sharedName = String(sharedSchool.props.name ?? '');

    for (const tEdge of projection.studiedAt) {
      if (tEdge.toId !== fEdge.toId || tEdge.fromId === args.founderId) continue;
      if (!targetPeopleIds.has(tEdge.fromId)) continue;
      const person = peopleById.get(tEdge.fromId);
      if (!person) continue;
      matches.push({
        personId: person.id,
        person: String(person.props.full_name ?? person.props.name ?? ''),
        title: (person.props.title as string | null) ?? null,
        sharedType: 'School',
        sharedName,
        founderRel: fEdge.rel,
        targetRel: 'STUDIED_AT',
        fStart: null,
        fEnd: null,
        tStart: null,
        tEnd: null,
      });
    }
  }

  return matches;
}
