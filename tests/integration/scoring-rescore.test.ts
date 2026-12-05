import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  icpVersions,
  leads,
  organizations,
  products,
  signals,
  sources,
} from '@/lib/db/schema';
import { rescoreLeadsForOrg } from '@/lib/scoring';

describe('P10/10d rescoreLeadsForOrg integration (live Postgres)', () => {
  let testOrgId: string;
  let leadId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();

    const [org] = await db
      .insert(organizations)
      .values({ name: `Scoring Test Org ${Date.now()}` })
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
      .values({
        orgId: testOrgId,
        name: 'Scored Corp',
        domain: 'scored.example',
        industry: 'Software',
        employeeCount: 250,
        hqCountry: 'US',
      })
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

    const [src] = await db
      .insert(sources)
      .values({
        orgId: testOrgId,
        url: 'https://scored.example/news',
        sourceType: 'press_release',
        contentHash: `hash-${Date.now()}`,
        text: 'Scored Corp raised Series B.',
      })
      .returning();
    if (!src) throw new Error('Failed to create source');

    await db.insert(signals).values({
      orgId: testOrgId,
      companyId: comp.id,
      type: 'funding',
      title: 'Series B',
      sourceId: src.id,
      quote: 'Scored Corp raised Series B.',
      strength: '0.90',
      isDemo: false,
    });
  });

  afterAll(async () => {
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('rescores leads in Postgres and writes fitScore, intentScore, compositeScore, and tier', async () => {
    const res = await rescoreLeadsForOrg(testOrgId);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.rescoredCount).toBe(1);

    const db = getDb();
    const [leadRow] = await db.select().from(leads).where(eq(leads.id, leadId));
    expect(leadRow?.fitScore).toBe(75);
    expect(leadRow?.intentScore).toBeGreaterThan(0);
    expect(leadRow?.compositeScore).toBeGreaterThan(0);
    expect(['A', 'B', 'C']).toContain(leadRow?.tier);
  });
});
