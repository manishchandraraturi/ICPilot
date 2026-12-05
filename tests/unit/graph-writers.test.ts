import { describe, expect, it, vi } from 'vitest';
import {
  syncCompetitorToGraph,
  syncDiscoveredLeadToGraph,
  upsertCompanyNode,
  upsertCompetitorNode,
  upsertPersonNode,
  upsertProductNode,
  upsertSchoolNode,
  upsertSignalNode,
  writeCompetesWithEdge,
  writeContactedViaEdge,
  writeHasSignalEdge,
  writeMatchedToEdge,
  writePreviouslyEmployedAtEdge,
  writeRepliedToEdge,
  writeStudiedAtEdge,
  writeUsesEdge,
  writeWorksAtEdge,
} from '@/lib/graph';

describe('P9/9b incremental graph node & relationship writers (GRA-01, GRA-02)', () => {
  it('writes all 6 spec directional relationships with parameterised $orgId', async () => {
    const calls: Array<{ cypher: string; params: Record<string, unknown> }> = [];
    const runner = vi.fn(async (cypher: string, params: Record<string, unknown>) => {
      calls.push({ cypher, params });
    });

    await writeWorksAtEdge({ orgId: 'org-1', personId: 'p1', companyId: 'c1', title: 'VP Eng' }, runner);
    await writePreviouslyEmployedAtEdge(
      { orgId: 'org-1', personId: 'p1', companyId: 'c2', title: 'Staff Eng', startYear: 2020, endYear: 2023 },
      runner,
    );
    await writeCompetesWithEdge({ orgId: 'org-1', competitorId: 'comp1', productId: 'prod1', category: 'direct' }, runner);
    await writeMatchedToEdge(
      { orgId: 'org-1', companyId: 'c1', productId: 'prod1', fit: 88, intent: 80, tier: 'A', icpVersionId: 'icp1' },
      runner,
    );
    await writeContactedViaEdge(
      { orgId: 'org-1', productId: 'prod1', personId: 'p1', channel: 'email', messageId: 'msg1', sentAt: '2026-12-05T00:00:00Z', actorType: 'rep' },
      runner,
    );
    await writeRepliedToEdge(
      { orgId: 'org-1', personId: 'p1', productId: 'prod1', messageId: 'msg1', repliedAt: '2026-12-05T01:00:00Z', sentiment: 'positive' },
      runner,
    );

    expect(calls).toHaveLength(6);
    expect(calls[0]?.cypher).toContain('MERGE (p)-[r:WORKS_AT]->(c)');
    expect(calls[1]?.cypher).toContain('MERGE (p)-[r:PREVIOUSLY_EMPLOYED_AT]->(c)');
    expect(calls[2]?.cypher).toContain('MERGE (comp)-[r:COMPETES_WITH]->(prod)');
    expect(calls[3]?.cypher).toContain('MERGE (c)-[r:MATCHED_TO]->(prod)');
    expect(calls[4]?.cypher).toContain('MERGE (prod)-[r:CONTACTED_VIA {message_id: $messageId}]->(p)');
    expect(calls[5]?.cypher).toContain('MERGE (p)-[r:REPLIED_TO {message_id: $messageId}]->(prod)');
    for (const c of calls) {
      expect(c.params.orgId).toBe('org-1');
    }
  });

  it('writes all 6 node labels and 3 additive edges with org_id', async () => {
    const calls: Array<{ cypher: string; params: Record<string, unknown> }> = [];
    const runner = vi.fn(async (cypher: string, params: Record<string, unknown>) => {
      calls.push({ cypher, params });
    });

    await upsertCompanyNode({ id: 'c1', orgId: 'org-1', name: 'Acme' }, runner);
    await upsertPersonNode({ id: 'p1', orgId: 'org-1', name: 'Elena' }, runner);
    await upsertProductNode({ id: 'prod1', orgId: 'org-1', name: 'ICPilot' }, runner);
    await upsertCompetitorNode({ id: 'comp1', orgId: 'org-1', name: 'Rival', category: 'direct' }, runner);
    await upsertSignalNode({ id: 'sig1', orgId: 'org-1', type: 'exec_hire', title: 'New VP' }, runner);
    await upsertSchoolNode({ id: 'sch1', orgId: 'org-1', name: 'MIT' }, runner);
    await writeHasSignalEdge({ orgId: 'org-1', companyId: 'c1', signalId: 'sig1' }, runner);
    await writeStudiedAtEdge({ orgId: 'org-1', personId: 'p1', schoolId: 'sch1', degree: 'BS' }, runner);
    await writeUsesEdge({ orgId: 'org-1', companyId: 'c1', competitorId: 'comp1' }, runner);

    expect(calls).toHaveLength(9);
    expect(calls[6]?.cypher).toContain('MERGE (c)-[r:HAS_SIGNAL]->(s)');
    expect(calls[7]?.cypher).toContain('MERGE (p)-[r:STUDIED_AT]->(s)');
    expect(calls[8]?.cypher).toContain('MERGE (c)-[r:USES]->(comp)');
  });

  it('NEGATIVE: degrades gracefully without throwing when Neo4j is unconfigured or throws an outage error (D8)', async () => {
    const failingRunner = vi.fn(async () => {
      throw new Error('Neo4j connection refused');
    });

    const leadRes = await syncDiscoveredLeadToGraph(
      {
        orgId: 'org-1',
        product: { id: 'prod1', name: 'ICPilot' },
        company: {
          id: 'c1',
          name: 'Acme',
          domain: 'acme.example',
          industry: 'SaaS',
          naics: '513210',
          employeeCount: 100,
          hqCountry: 'United States',
          isDemo: false,
        },
        lead: { fitScore: 85, intentScore: 70, tier: 'A', icpVersionId: 'icp1', excluded: false },
      },
      failingRunner,
    );
    expect(leadRes).toEqual({ ok: true, value: { synced: false } });

    const compRes = await syncCompetitorToGraph(
      {
        orgId: 'org-1',
        product: { id: 'prod1', name: 'ICPilot' },
        competitor: { id: 'comp1', name: 'Rival', category: 'direct', domain: 'rival.example' },
      },
      failingRunner,
    );
    expect(compRes).toEqual({ ok: true, value: { synced: false } });
  });
});
