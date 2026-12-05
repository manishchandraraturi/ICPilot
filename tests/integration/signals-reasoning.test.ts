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
import { getGraphReasoningInsights } from '@/lib/signals';

describe('P10/10c getGraphReasoningInsights integration (live Postgres)', () => {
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
      .values({ orgId: testOrgId, name: 'Apex FinOps', domain: 'apex.example' })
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
      name: 'LegacyBilling',
      category: 'direct',
      isDemo: false,
    });

    const [src] = await db
      .insert(sources)
      .values({
        orgId: testOrgId,
        url: 'https://apex.example/careers',
        sourceType: 'job_posting',
        contentHash: `hash-${Date.now()}`,
        text: 'Apex FinOps is hiring VP of Finance and Director of RevOps while reviewing LegacyBilling renewal.',
      })
      .returning();
    if (!src) throw new Error('Failed to create source');

    await db.insert(signals).values([
      {
        orgId: testOrgId,
        companyId: comp.id,
        type: 'job_posting',
        title: 'VP of Finance',
        sourceId: src.id,
        quote: 'Apex FinOps is hiring VP of Finance',
        strength: '0.85',
        isDemo: false,
      },
      {
        orgId: testOrgId,
        companyId: comp.id,
        type: 'job_posting',
        title: 'Director of RevOps',
        sourceId: src.id,
        quote: 'Director of RevOps',
        strength: '0.85',
        isDemo: false,
      },
      {
        orgId: testOrgId,
        companyId: comp.id,
        type: 'renewal_window',
        title: 'LegacyBilling renewal review',
        sourceId: src.id,
        quote: 'reviewing LegacyBilling renewal',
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

  it('updates leads.likelyEvaluating = true and returns Q2 + Q3 evidence', async () => {
    const res = await getGraphReasoningInsights(testOrgId);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.jobReqEvaluations).toHaveLength(1);
    expect(res.value.jobReqEvaluations[0]?.stage).toBe('likely_evaluating');
    expect(res.value.jobReqEvaluations[0]?.evidence).toHaveLength(2);
    expect(res.value.displacementOpportunities).toHaveLength(1);
    expect(res.value.displacementOpportunities[0]?.competitor).toBe('LegacyBilling');

    const db = getDb();
    const [leadRow] = await db.select().from(leads).where(eq(leads.id, leadId));
    expect(leadRow?.likelyEvaluating).toBe(true);
  });
});
