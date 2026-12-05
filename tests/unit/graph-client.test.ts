import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ManagedTransaction } from 'neo4j-driver';
import { describe, expect, it, vi } from 'vitest';
import {
  applyGraphConstraints,
  getNeo4jDriver,
  parseCypherStatements,
  rebuildGraphForOrg,
  syncProjectionInTx,
  type OrgGraphProjection,
} from '@/lib/graph';

describe('P9/9a Neo4j client & constraints (GRA-01, GRA-02)', () => {
  it('parses all 6 uniqueness constraints and 2 indexes from graph/constraints.cypher', () => {
    const cypher = readFileSync(resolve(process.cwd(), 'graph', 'constraints.cypher'), 'utf8');
    const stmts = parseCypherStatements(cypher);
    expect(stmts).toHaveLength(8);
    expect(stmts.some((s) => s.includes('company_id') && s.includes('(n:Company)'))).toBe(true);
    expect(stmts.some((s) => s.includes('person_id') && s.includes('(n:Person)'))).toBe(true);
    expect(stmts.some((s) => s.includes('product_id') && s.includes('(n:Product)'))).toBe(true);
    expect(stmts.some((s) => s.includes('competitor_id') && s.includes('(n:Competitor)'))).toBe(true);
    expect(stmts.some((s) => s.includes('signal_id') && s.includes('(n:Signal)'))).toBe(true);
    expect(stmts.some((s) => s.includes('school_id') && s.includes('(n:School)'))).toBe(true);
    expect(stmts.some((s) => s.includes('company_org'))).toBe(true);
    expect(stmts.some((s) => s.includes('signal_type'))).toBe(true);
  });

  it('NEGATIVE: returns NOT_CONFIGURED when Neo4j env vars are missing', async () => {
    const emptyOverride = {
      NEO4J_URI: undefined,
      NEO4J_USERNAME: undefined,
      NEO4J_PASSWORD: undefined,
    };

    const driverRes = getNeo4jDriver(emptyOverride);
    expect(driverRes.ok).toBe(false);
    if (!driverRes.ok) {
      expect(driverRes.error.code).toBe('NOT_CONFIGURED');
    }

    const constraintsRes = await applyGraphConstraints(emptyOverride);
    expect(constraintsRes.ok).toBe(false);
    if (!constraintsRes.ok) {
      expect(constraintsRes.error.code).toBe('NOT_CONFIGURED');
    }

    const rebuildRes = await rebuildGraphForOrg('00000000-0000-4000-8000-000000000001', emptyOverride);
    expect(rebuildRes.ok).toBe(false);
  });

  it('issues parameterised MERGE Cypher queries with org_id bound on every node/edge batch', async () => {
    const calls: Array<{ cypher: string; params: Record<string, unknown> }> = [];
    const mockTx = {
      run: vi.fn(async (cypher: string, params: Record<string, unknown>) => {
        calls.push({ cypher, params });
        return { records: [] };
      }),
    } as unknown as ManagedTransaction;

    const projection: OrgGraphProjection = {
      orgId: 'org-123',
      products: [{ id: 'prod-1', props: { id: 'prod-1', org_id: 'org-123', name: 'ICPilot' } }],
      companies: [{ id: 'comp-1', props: { id: 'comp-1', org_id: 'org-123', name: 'Acme' } }],
      people: [{ id: 'ppl-1', props: { id: 'ppl-1', org_id: 'org-123', full_name: 'Jane' } }],
      competitors: [],
      signals: [],
      schools: [],
      worksAt: [{ fromId: 'ppl-1', toId: 'comp-1', props: { current: true } }],
      previouslyEmployedAt: [],
      studiedAt: [],
      competesWith: [],
      matchedTo: [{ fromId: 'comp-1', toId: 'prod-1', props: { stage: 'matched' } }],
      hasSignal: [],
    };

    const res = await syncProjectionInTx(mockTx, projection);
    expect(res).toEqual({ nodesSynced: 3, edgesSynced: 2 });
    expect(calls).toHaveLength(5);
    for (const c of calls) {
      expect(c.cypher).toContain('MERGE');
      if (c.cypher.includes('MATCH')) {
        expect(c.params.orgId).toBe('org-123');
      }
    }
  });
});
