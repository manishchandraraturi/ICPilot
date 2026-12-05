import { withNeo4jWriteSession } from './neo4j';

export type CypherWriteRunner = (cypher: string, params: Record<string, unknown>) => Promise<void>;

async function execWrite(
  runner: CypherWriteRunner | undefined,
  cypher: string,
  params: Record<string, unknown>,
): Promise<void> {
  if (runner) {
    await runner(cypher, params);
    return;
  }
  const res = await withNeo4jWriteSession(async (tx) => {
    await tx.run(cypher, params);
  });
  if (!res.ok) {
    throw new Error(res.error.message);
  }
}

export async function upsertCompanyNode(
  args: {
    id: string;
    orgId: string;
    name: string;
    domain?: string | null;
    industry?: string | null;
    naics?: string | null;
    employeeCount?: number | null;
    hqCountry?: string | null;
    tier?: string | null;
    compositeScore?: number | null;
    isDemo?: boolean;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    'MERGE (n:Company {id: $id}) SET n += $props',
    {
      id: args.id,
      props: {
        id: args.id,
        org_id: args.orgId,
        name: args.name,
        domain: args.domain ?? null,
        industry: args.industry ?? null,
        naics: args.naics ?? null,
        employee_count: args.employeeCount ?? null,
        hq_country: args.hqCountry ?? null,
        tier: args.tier ?? null,
        composite_score: args.compositeScore ?? null,
        is_demo: args.isDemo ?? false,
      },
    },
  );
}

export async function upsertPersonNode(
  args: {
    id: string;
    orgId: string;
    name: string;
    title?: string | null;
    seniority?: string | null;
    linkedinUrl?: string | null;
    isFounder?: boolean;
    isDemo?: boolean;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    'MERGE (n:Person {id: $id}) SET n += $props',
    {
      id: args.id,
      props: {
        id: args.id,
        org_id: args.orgId,
        name: args.name,
        title: args.title ?? null,
        seniority: args.seniority ?? null,
        linkedin_url: args.linkedinUrl ?? null,
        is_founder: args.isFounder ?? false,
        is_demo: args.isDemo ?? false,
      },
    },
  );
}

export async function upsertProductNode(
  args: { id: string; orgId: string; name: string; isOurs?: boolean },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    'MERGE (n:Product {id: $id}) SET n += $props',
    {
      id: args.id,
      props: {
        id: args.id,
        org_id: args.orgId,
        name: args.name,
        is_ours: args.isOurs ?? true,
      },
    },
  );
}

export async function upsertCompetitorNode(
  args: { id: string; orgId: string; name: string; category: string; domain?: string | null },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    'MERGE (n:Competitor {id: $id}) SET n += $props',
    {
      id: args.id,
      props: {
        id: args.id,
        org_id: args.orgId,
        name: args.name,
        category: args.category,
        domain: args.domain ?? null,
      },
    },
  );
}

export async function upsertSignalNode(
  args: {
    id: string;
    orgId: string;
    type: string;
    title: string;
    sourceUrl?: string | null;
    strength?: number | null;
    detectedAt?: string | null;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    'MERGE (n:Signal {id: $id}) SET n += $props',
    {
      id: args.id,
      props: {
        id: args.id,
        org_id: args.orgId,
        type: args.type,
        title: args.title,
        source_url: args.sourceUrl ?? null,
        strength: args.strength ?? null,
        detected_at: args.detectedAt ?? new Date().toISOString(),
      },
    },
  );
}

export async function upsertSchoolNode(
  args: { id: string; orgId: string; name: string },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    'MERGE (n:School {id: $id}) SET n += $props',
    {
      id: args.id,
      props: { id: args.id, org_id: args.orgId, name: args.name },
    },
  );
}

export async function writeWorksAtEdge(
  args: {
    orgId: string;
    personId: string;
    companyId: string;
    title?: string | null;
    sinceYear?: number | null;
    sourceUrl?: string | null;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (p:Person {id: $personId, org_id: $orgId}), (c:Company {id: $companyId, org_id: $orgId})
     MERGE (p)-[r:WORKS_AT]->(c)
     SET r += $props`,
    {
      orgId: args.orgId,
      personId: args.personId,
      companyId: args.companyId,
      props: {
        title: args.title ?? null,
        since_year: args.sinceYear ?? null,
        source_url: args.sourceUrl ?? null,
      },
    },
  );
}

export async function writePreviouslyEmployedAtEdge(
  args: {
    orgId: string;
    personId: string;
    companyId: string;
    title?: string | null;
    startYear?: number | null;
    endYear?: number | null;
    sourceUrl?: string | null;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (p:Person {id: $personId, org_id: $orgId}), (c:Company {id: $companyId, org_id: $orgId})
     MERGE (p)-[r:PREVIOUSLY_EMPLOYED_AT]->(c)
     SET r += $props`,
    {
      orgId: args.orgId,
      personId: args.personId,
      companyId: args.companyId,
      props: {
        title: args.title ?? null,
        start_year: args.startYear ?? null,
        end_year: args.endYear ?? null,
        source_url: args.sourceUrl ?? null,
      },
    },
  );
}

export async function writeCompetesWithEdge(
  args: { orgId: string; competitorId: string; productId: string; category: string },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (comp:Competitor {id: $competitorId, org_id: $orgId}), (prod:Product {id: $productId, org_id: $orgId})
     MERGE (comp)-[r:COMPETES_WITH]->(prod)
     SET r += $props`,
    {
      orgId: args.orgId,
      competitorId: args.competitorId,
      productId: args.productId,
      props: { category: args.category },
    },
  );
}

export async function writeMatchedToEdge(
  args: {
    orgId: string;
    companyId: string;
    productId: string;
    fit?: number | null;
    intent?: number | null;
    tier?: string | null;
    icpVersionId?: string | null;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (c:Company {id: $companyId, org_id: $orgId}), (prod:Product {id: $productId, org_id: $orgId})
     MERGE (c)-[r:MATCHED_TO]->(prod)
     SET r += $props`,
    {
      orgId: args.orgId,
      companyId: args.companyId,
      productId: args.productId,
      props: {
        fit: args.fit ?? null,
        intent: args.intent ?? null,
        tier: args.tier ?? null,
        icp_version_id: args.icpVersionId ?? null,
      },
    },
  );
}

export async function writeContactedViaEdge(
  args: {
    orgId: string;
    productId: string;
    personId: string;
    channel: string;
    messageId: string;
    sentAt: string;
    actorType: string;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (prod:Product {id: $productId, org_id: $orgId}), (p:Person {id: $personId, org_id: $orgId})
     MERGE (prod)-[r:CONTACTED_VIA {message_id: $messageId}]->(p)
     SET r += $props`,
    {
      orgId: args.orgId,
      productId: args.productId,
      personId: args.personId,
      messageId: args.messageId,
      props: {
        channel: args.channel,
        message_id: args.messageId,
        sent_at: args.sentAt,
        actor_type: args.actorType,
      },
    },
  );
}

export async function writeRepliedToEdge(
  args: {
    orgId: string;
    personId: string;
    productId: string;
    messageId: string;
    repliedAt: string;
    sentiment?: string | null;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (p:Person {id: $personId, org_id: $orgId}), (prod:Product {id: $productId, org_id: $orgId})
     MERGE (p)-[r:REPLIED_TO {message_id: $messageId}]->(prod)
     SET r += $props`,
    {
      orgId: args.orgId,
      personId: args.personId,
      productId: args.productId,
      messageId: args.messageId,
      props: {
        message_id: args.messageId,
        replied_at: args.repliedAt,
        sentiment: args.sentiment ?? null,
      },
    },
  );
}

export async function writeHasSignalEdge(
  args: { orgId: string; companyId: string; signalId: string },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (c:Company {id: $companyId, org_id: $orgId}), (s:Signal {id: $signalId, org_id: $orgId})
     MERGE (c)-[r:HAS_SIGNAL]->(s)`,
    { orgId: args.orgId, companyId: args.companyId, signalId: args.signalId },
  );
}

export async function writeStudiedAtEdge(
  args: {
    orgId: string;
    personId: string;
    schoolId: string;
    degree?: string | null;
    startYear?: number | null;
    endYear?: number | null;
    sourceUrl?: string | null;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (p:Person {id: $personId, org_id: $orgId}), (s:School {id: $schoolId, org_id: $orgId})
     MERGE (p)-[r:STUDIED_AT]->(s)
     SET r += $props`,
    {
      orgId: args.orgId,
      personId: args.personId,
      schoolId: args.schoolId,
      props: {
        degree: args.degree ?? null,
        start_year: args.startYear ?? null,
        end_year: args.endYear ?? null,
        source_url: args.sourceUrl ?? null,
      },
    },
  );
}

export async function writeUsesEdge(
  args: { orgId: string; companyId: string; competitorId: string; sourceUrl?: string | null },
  runner?: CypherWriteRunner,
): Promise<void> {
  await execWrite(
    runner,
    `MATCH (c:Company {id: $companyId, org_id: $orgId}), (comp:Competitor {id: $competitorId, org_id: $orgId})
     MERGE (c)-[r:USES]->(comp)
     SET r += $props`,
    {
      orgId: args.orgId,
      companyId: args.companyId,
      competitorId: args.competitorId,
      props: { source_url: args.sourceUrl ?? null },
    },
  );
}

export async function recordOutreachSentGraphEdge(
  args: {
    orgId: string;
    personId: string;
    productId: string;
    channel: string;
    sentAt: string;
    messageId: string;
    actorType?: string;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await writeContactedViaEdge({ ...args, actorType: args.actorType ?? 'rep' }, runner);
}

export async function recordOutreachReplyGraphEdge(
  args: {
    orgId: string;
    personId: string;
    productId: string;
    messageId?: string;
    repliedAt: string;
    sentiment?: string | null;
  },
  runner?: CypherWriteRunner,
): Promise<void> {
  await writeRepliedToEdge({ ...args, messageId: args.messageId ?? 'unknown' }, runner);
}
