import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  costLedger,
  enrichmentResults,
  icpVersions,
  leads,
  organizations,
  people,
  products,
} from '@/lib/db/schema';
import { enrichLeadById, type EnrichmentProvider } from '@/lib/enrichment';

describe('P11/11c enrichLeadById integration (live Postgres)', () => {
  let testOrgId: string;
  let leadId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();

    const [org] = await db
      .insert(organizations)
      .values({ name: `Enrichment Pipeline Org ${Date.now()}` })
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
      .values({ orgId: testOrgId, name: 'PipeCo', domain: 'pipe.example' })
      .returning();
    if (!comp) throw new Error('Failed to create company');

    await db.insert(people).values({
      orgId: testOrgId,
      companyId: comp.id,
      fullName: 'Priya Nair',
      title: 'VP Engineering',
    });

    const [lead] = await db
      .insert(leads)
      .values({
        orgId: testOrgId,
        productId: prod.id,
        icpVersionId: icp.id,
        companyId: comp.id,
        stage: 'qualified',
        excluded: false,
        isDemo: false,
      })
      .returning();
    if (!lead) throw new Error('Failed to create lead');
    leadId = lead.id;
  });

  afterAll(async () => {
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('persists enrichment_results, debits credits, and blocks at 0 credits (402 CREDITS_EXHAUSTED)', async () => {
    const mockProvider: EnrichmentProvider = {
      name: 'hunter',
      isConfigured: () => true,
      enrich: async (_input, field) => ({
        provider: 'hunter',
        field,
        status: 'verified',
        value:
          field === 'email'
            ? 'priya@pipe.example'
            : field === 'linkedin'
              ? 'https://www.linkedin.com/in/priyanair'
              : field === 'domain'
                ? 'pipe.example'
                : 'Austin, TX, US',
        confidence: 0.95,
        deliverability: 'deliverable',
      }),
    };

    const res = await enrichLeadById({
      orgId: testOrgId,
      leadId,
      providers: [mockProvider],
      resolveMxFn: async () => [{ exchange: 'mx.pipe.example', priority: 10 }],
    });
    expect(res.ok).toBe(true);

    const db = getDb();
    const rows = await db
      .select()
      .from(enrichmentResults)
      .where(eq(enrichmentResults.leadId, leadId));
    expect(rows).toHaveLength(4);

    // Drain credits to 0 and verify CREDITS_EXHAUSTED
    await db.insert(costLedger).values({
      orgId: testOrgId,
      kind: 'drain_for_test',
      credits: '95',
    });
    const blocked = await enrichLeadById({
      orgId: testOrgId,
      leadId,
      providers: [mockProvider],
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error.code).toBe('CREDITS_EXHAUSTED');
    }
  });
});
