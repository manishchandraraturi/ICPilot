import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import type { ManagedTransaction } from 'neo4j-driver';
import { getDb } from '@/lib/db/client';
import {
  companies,
  competitors,
  founderProfile,
  leads,
  people,
  products,
  signals,
} from '@/lib/db/schema';
import type { ServerEnv } from '@/lib/env';
import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { ok, type Result } from '@/lib/result';
import { getNeo4jDriver, withNeo4jWriteSession } from './neo4j';

export interface GraphNodeRow {
  id: string;
  props: Record<string, unknown>;
}

export interface GraphEdgeRow {
  fromId: string;
  toId: string;
  props: Record<string, unknown>;
}

export interface OrgGraphProjection {
  orgId: string;
  products: GraphNodeRow[];
  companies: GraphNodeRow[];
  people: GraphNodeRow[];
  competitors: GraphNodeRow[];
  signals: GraphNodeRow[];
  schools: GraphNodeRow[];
  worksAt: GraphEdgeRow[];
  previouslyEmployedAt: GraphEdgeRow[];
  studiedAt: GraphEdgeRow[];
  competesWith: GraphEdgeRow[];
  matchedTo: GraphEdgeRow[];
  hasSignal: GraphEdgeRow[];
}

export function parseCypherStatements(cypherText: string): string[] {
  const cleaned = cypherText
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      return trimmed.length > 0 && !trimmed.startsWith('//') && !trimmed.startsWith('--');
    })
    .join('\n');

  return cleaned
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export async function applyGraphConstraints(
  envOverride?: Partial<ServerEnv>,
): Promise<Result<{ applied: number }, AppError>> {
  const path = resolve(process.cwd(), 'graph', 'constraints.cypher');
  const text = await readFile(path, 'utf8');
  const statements = parseCypherStatements(text);

  const res = await withNeo4jWriteSession(async (tx) => {
    for (const stmt of statements) {
      await tx.run(stmt);
    }
    return statements.length;
  }, envOverride);

  if (!res.ok) return res;
  return ok({ applied: res.value });
}

export async function loadOrgGraphProjectionFromPostgres(
  orgId: string,
): Promise<Result<OrgGraphProjection, AppError>> {
  const db = getDb();
  const [prodRows, compRows, pplRows, competitorRows, sigRows, leadRows, founderRows] =
    await Promise.all([
      db.select().from(products).where(eq(products.orgId, orgId)),
      db.select().from(companies).where(eq(companies.orgId, orgId)),
      db.select().from(people).where(eq(people.orgId, orgId)),
      db.select().from(competitors).where(eq(competitors.orgId, orgId)),
      db.select().from(signals).where(eq(signals.orgId, orgId)),
      db.select().from(leads).where(eq(leads.orgId, orgId)),
      db.select().from(founderProfile).where(eq(founderProfile.orgId, orgId)),
    ]);

  const companyNodes: GraphNodeRow[] = compRows.map((c) => ({
    id: c.id,
    props: {
      id: c.id,
      org_id: orgId,
      name: c.name,
      domain: c.domain ?? null,
      industry: c.industry ?? null,
      hq_country: c.hqCountry ?? null,
      is_demo: c.isDemo,
    },
  }));

  const personNodes: GraphNodeRow[] = pplRows.map((p) => ({
    id: p.id,
    props: {
      id: p.id,
      org_id: orgId,
      full_name: p.fullName,
      title: p.title ?? null,
      seniority: p.seniority ?? null,
      is_founder: false,
      is_demo: p.isDemo,
    },
  }));

  const worksAt: GraphEdgeRow[] = pplRows
    .filter((p) => Boolean(p.companyId))
    .map((p) => ({
      fromId: p.id,
      toId: p.companyId!,
      props: { title: p.title ?? null, current: true },
    }));

  const previouslyEmployedAt: GraphEdgeRow[] = [];
  const studiedAt: GraphEdgeRow[] = [];
  const schools: GraphNodeRow[] = [];

  for (const fp of founderRows) {
    const founderId = `founder:${fp.id}`;
    personNodes.push({
      id: founderId,
      props: {
        id: founderId,
        org_id: orgId,
        full_name: fp.fullName ?? 'Founder',
        title: 'Founder',
        is_founder: true,
        is_demo: false,
      },
    });

    const employers = Array.isArray(fp.employers)
      ? (fp.employers as Array<{ company?: string; role?: string }>)
      : [];
    for (const emp of employers) {
      if (!emp.company) continue;
      const empCompId = `employer:${orgId}:${emp.company.toLowerCase().replace(/\s+/g, '_')}`;
      companyNodes.push({
        id: empCompId,
        props: { id: empCompId, org_id: orgId, name: emp.company, is_demo: false },
      });
      previouslyEmployedAt.push({
        fromId: founderId,
        toId: empCompId,
        props: { role: emp.role ?? null },
      });
    }

    const schoolList = Array.isArray(fp.schools)
      ? (fp.schools as Array<{ school?: string; degree?: string }>)
      : [];
    for (const sch of schoolList) {
      if (!sch.school) continue;
      const schId = `school:${orgId}:${sch.school.toLowerCase().replace(/\s+/g, '_')}`;
      schools.push({
        id: schId,
        props: { id: schId, org_id: orgId, name: sch.school },
      });
      studiedAt.push({
        fromId: founderId,
        toId: schId,
        props: { degree: sch.degree ?? null },
      });
    }
  }

  return ok({
    orgId,
    products: prodRows.map((p) => ({
      id: p.id,
      props: { id: p.id, org_id: orgId, name: p.name, domain: p.domain ?? null, is_demo: p.isDemo },
    })),
    companies: companyNodes,
    people: personNodes,
    competitors: competitorRows.map((c) => ({
      id: c.id,
      props: {
        id: c.id,
        org_id: orgId,
        name: c.name,
        category: c.category,
        domain: c.domain ?? null,
        is_demo: c.isDemo,
      },
    })),
    signals: sigRows.map((s) => ({
      id: s.id,
      props: {
        id: s.id,
        org_id: orgId,
        type: s.type,
        title: s.title,
        detected_at: (s.detectedAt ?? new Date()).toISOString(),
        is_demo: s.isDemo,
      },
    })),
    schools,
    worksAt,
    previouslyEmployedAt,
    studiedAt,
    competesWith: competitorRows.map((c) => ({
      fromId: c.productId,
      toId: c.id,
      props: { category: c.category },
    })),
    matchedTo: leadRows.map((l) => ({
      fromId: l.companyId,
      toId: l.productId,
      props: { lead_id: l.id, stage: l.stage, excluded: l.excluded },
    })),
    hasSignal: sigRows.map((s) => ({
      fromId: s.companyId,
      toId: s.id,
      props: {},
    })),
  });
}

async function mergeNodes(
  tx: ManagedTransaction,
  label: string,
  rows: GraphNodeRow[],
): Promise<number> {
  if (rows.length === 0) return 0;
  await tx.run(
    `UNWIND $rows AS row MERGE (n:${label} {id: row.id}) SET n += row.props`,
    { rows },
  );
  return rows.length;
}

async function mergeEdges(
  tx: ManagedTransaction,
  fromLabel: string,
  relType: string,
  toLabel: string,
  orgId: string,
  edges: GraphEdgeRow[],
): Promise<number> {
  if (edges.length === 0) return 0;
  await tx.run(
    `UNWIND $edges AS edge
     MATCH (a:${fromLabel} {id: edge.fromId, org_id: $orgId})
     MATCH (b:${toLabel} {id: edge.toId, org_id: $orgId})
     MERGE (a)-[r:${relType}]->(b)
     SET r += edge.props`,
    { orgId, edges },
  );
  return edges.length;
}

export async function syncProjectionInTx(
  tx: ManagedTransaction,
  projection: OrgGraphProjection,
): Promise<{ nodesSynced: number; edgesSynced: number }> {
  const nodesSynced =
    (await mergeNodes(tx, 'Product', projection.products)) +
    (await mergeNodes(tx, 'Company', projection.companies)) +
    (await mergeNodes(tx, 'Person', projection.people)) +
    (await mergeNodes(tx, 'Competitor', projection.competitors)) +
    (await mergeNodes(tx, 'Signal', projection.signals)) +
    (await mergeNodes(tx, 'School', projection.schools));

  const edgesSynced =
    (await mergeEdges(tx, 'Person', 'WORKS_AT', 'Company', projection.orgId, projection.worksAt)) +
    (await mergeEdges(
      tx,
      'Person',
      'PREVIOUSLY_EMPLOYED_AT',
      'Company',
      projection.orgId,
      projection.previouslyEmployedAt,
    )) +
    (await mergeEdges(tx, 'Person', 'STUDIED_AT', 'School', projection.orgId, projection.studiedAt)) +
    (await mergeEdges(
      tx,
      'Product',
      'COMPETES_WITH',
      'Competitor',
      projection.orgId,
      projection.competesWith,
    )) +
    (await mergeEdges(tx, 'Company', 'MATCHED_TO', 'Product', projection.orgId, projection.matchedTo)) +
    (await mergeEdges(tx, 'Company', 'HAS_SIGNAL', 'Signal', projection.orgId, projection.hasSignal));

  return { nodesSynced, edgesSynced };
}

export async function syncProjectionToNeo4j(
  projection: OrgGraphProjection,
  envOverride?: Partial<ServerEnv>,
): Promise<Result<{ nodesSynced: number; edgesSynced: number }, AppError>> {
  return withNeo4jWriteSession((tx) => syncProjectionInTx(tx, projection), envOverride);
}

export async function rebuildGraphForOrg(
  orgId: string,
  envOverride?: Partial<ServerEnv>,
): Promise<Result<{ orgId: string; nodesSynced: number; edgesSynced: number }, AppError>> {
  const driverCheck = getNeo4jDriver(envOverride);
  if (!driverCheck.ok) return driverCheck;

  const projRes = await loadOrgGraphProjectionFromPostgres(orgId);
  if (!projRes.ok) return projRes;

  const writeRes = await withNeo4jWriteSession(async (tx) => {
    await tx.run('MATCH (n {org_id: $orgId}) DETACH DELETE n', { orgId });
    return syncProjectionInTx(tx, projRes.value);
  }, envOverride);

  if (!writeRes.ok) return writeRes;

  await emitAgentEvent({
    orgId,
    type: 'graph',
    message: `Rebuilt Neo4j graph: ${writeRes.value.nodesSynced} nodes, ${writeRes.value.edgesSynced} edges`,
    data: writeRes.value,
  });

  return ok({ orgId, ...writeRes.value });
}
