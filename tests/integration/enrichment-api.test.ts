import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  costLedger,
  icpVersions,
  leads,
  organizations,
  products,
} from '@/lib/db/schema';
import { enrichLeadsBatch, listEnrichmentOverviewForOrg } from '@/lib/enrichment';

describe('P11/11d enrichment query & batch integration (live Postgres)', () => {
  let testOrgId: string;
  let leadId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();

    const [org] = await db
      .insert(organizations)
      .values({ name: `Enrich API Org ${Date.now()}` })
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
      .values({ orgId: testOrgId, name: 'BatchCo', domain: 'batch.example' })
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

  it('lists enrichment overview and blocks enrichLeadsBatch when credits are 0', async () => {
    const overview = await listEnrichmentOverviewForOrg(testOrgId, false);
    expect(overview.ok).toBe(true);
    if (!overview.ok) return;
    expect(overview.value.leads).toHaveLength(1);
    expect(overview.value.creditBalance).toBe(100);

    const db = getDb();
    await db.insert(costLedger).values({
      orgId: testOrgId,
      kind: 'drain',
      credits: '100',
    });

    const blocked = await enrichLeadsBatch({ orgId: testOrgId, leadIds: [leadId] });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error.code).toBe('CREDITS_EXHAUSTED');
    }
  });
});
