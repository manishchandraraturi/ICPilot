import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  competitors,
  icpVersions,
  leads,
  organizations,
  products,
  signals,
  sources,
} from '@/lib/db/schema';
import { evaluateGraphReasoningForOrg } from '@/lib/signals';

describe('P10/10c evaluateGraphReasoningForOrg integration (live Postgres)', () => {
  let testOrgId: string;
  let leadId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();

    const [org] = await db
      .insert(organizations)
      .values({ name: `Reasoning Test Org ${Date.now()}` })
      .returning();
    if (!org) throw new Error('Failed to create org');
    testOrgId = org.id;

    const [prod] = await db
      .insert(products)
      .values({ orgId: testOrgId, name: 'ICPilot' })
      .returning();
    if (!prod) throw new Error('Failed to create product');

    const [icp] = await db
      .insert(icpVersions)
      .values({ orgId: testOrgId, productId: prod.id, version: 1, status: 'approved', fields: {} })
      .returning();
    if (!icp) throw new Error('Failed to create icp');

    const [comp] = await db
      .insert(companies)
      .values({ orgId: testOrgId, name: 'Acme Cloud', domain: 'acme.example' })
      .returning();
    if (!comp) throw new Error('Failed to create company');

    const [lead] = await db
      .insert(leads)
      .values({
        orgId: testOrgId,
        productId: prod.id,
        icpVersionId: icp.id,
        companyId: comp.id,
        stage: 'qualified',
        likelyEvaluating: false,
        excluded: false,
        isDemo: false,
      })
      .returning();
    if (!lead) throw new Error('Failed to create lead');
    leadId = lead.id;

    await db.insert(competitors).values({
      orgId: testOrgId,
      productId: prod.id,
      name: 'LegacyCRM',
      category: 'direct',
      isDemo: false,
    });

    const [src] = await db
      .insert(sources)
      .values({
        orgId: testOrgId,
        url: 'https://acme.example/careers',
        sourceType: 'job_posting',
        contentHash: `hash-${Date.now()}`,
        text: 'Acme Cloud is hiring VP of RevOps and reviewing LegacyCRM renewal.',
      })
      .returning();
    if (!src) throw new Error('Failed to create source');

    await db.insert(signals).values([
      {
        orgId: testOrgId,
        companyId: comp.id,
        type: 'job_posting',
        title: 'Hiring VP of RevOps',
        sourceId: src.id,
        quote: 'Acme Cloud is hiring VP of RevOps',
        strength: '0.85',
        isDemo: false,
      },
      {
        orgId: testOrgId,
        companyId: comp.id,
        type: 'renewal_window',
        title: 'LegacyCRM renewal review',
        sourceId: src.id,
        quote: 'reviewing LegacyCRM renewal',
        strength: '0.90',
        isDemo: false,
      },
    ]);
  });

  afterAll(async () => {
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('flags leads.likelyEvaluating = true and returns job-req & displacement items', async () => {
    const res = await evaluateGraphReasoningForOrg(testOrgId);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.jobReqEvaluations).toHaveLength(1);
    expect(res.value.displacementOpportunities).toHaveLength(1);
    expect(res.value.displacementOpportunities[0]?.competitorName).toBe('LegacyCRM');
    expect(res.value.leadsFlaggedCount).toBe(1);

    const db = getDb();
    const [leadRow] = await db.select().from(leads).where(eq(leads.id, leadId));
    expect(leadRow?.likelyEvaluating).toBe(true);
  });
});
