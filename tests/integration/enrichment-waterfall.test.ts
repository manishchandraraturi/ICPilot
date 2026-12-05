import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  enrichmentResults,
  icpVersions,
  leads,
  organizations,
  people,
  products,
} from '@/lib/db/schema';
import { runEnrichmentWaterfall, type EnrichmentProvider } from '@/lib/enrichment';

describe('P11/11c runEnrichmentWaterfall integration (live Postgres)', () => {
  let testOrgId: string;
  let leadId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();

    const [org] = await db
      .insert(organizations)
      .values({ name: `Enrichment Test Org ${Date.now()}` })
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
      .values({ orgId: testOrgId, name: 'EnrichCo', domain: 'enrich.example' })
      .returning();
    if (!comp) throw new Error('Failed to create company');

    await db.insert(people).values({
      orgId: testOrgId,
      companyId: comp.id,
      fullName: 'Jane Doe',
      title: 'VP Sales',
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

  it('persists enrichment_results with mxValid = true and stops early on verified email', async () => {
    const mockProvider: EnrichmentProvider = {
      name: 'hunter',
      isConfigured: () => true,
      enrich: async (_input, field) => ({
        provider: 'hunter',
        field,
        status: 'verified',
        value:
          field === 'email'
            ? 'jane@enrich.example'
            : field === 'linkedin'
              ? 'https://www.linkedin.com/in/janedoe'
              : field === 'domain'
                ? 'enrich.example'
                : 'Austin, TX, US',
        confidence: 0.95,
        deliverability: 'deliverable',
      }),
    };

    const res = await runEnrichmentWaterfall({
      orgId: testOrgId,
      leadId,
      providers: [mockProvider],
      mxResolver: async () => [{ exchange: 'mx.enrich.example', priority: 10 }],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.mxValid).toBe(true);

    const db = getDb();
    const rows = await db
      .select()
      .from(enrichmentResults)
      .where(eq(enrichmentResults.leadId, leadId));
    expect(rows).toHaveLength(4);
    const emailRow = rows.find((r) => r.field === 'email');
    expect(emailRow?.mxValid).toBe(true);
    expect(emailRow?.value).toBe('jane@enrich.example');
  });
});
