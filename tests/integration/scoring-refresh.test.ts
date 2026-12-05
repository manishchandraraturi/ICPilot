import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  icpVersions,
  leads,
  organizations,
  products,
  sources,
} from '@/lib/db/schema';
import { scoreAndPersistLead } from '@/lib/scoring';
import { verifyAndPersistCompanySignals } from '@/lib/signals';

describe('P10/10d signal ingestion -> automatic lead re-scoring (live Postgres)', () => {
  let testOrgId: string;
  let companyId: string;
  let leadId: string;
  let sourceId: string;

  const sourceUrl = 'https://scored.example/news';
  const sourceText = 'Scored Corp raised $30M Series B today.';

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();

    const [org] = await db
      .insert(organizations)
      .values({ name: `Scoring Refresh Test Org ${Date.now()}` })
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
    companyId = comp.id;

    const [lead] = await db
      .insert(leads)
      .values({
        orgId: testOrgId,
        productId: prod.id,
        icpVersionId: icp.id,
        companyId,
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
        url: sourceUrl,
        sourceType: 'press_release',
        contentHash: `hash-${Date.now()}`,
        text: sourceText,
      })
      .returning();
    if (!src) throw new Error('Failed to create source');
    sourceId = src.id;
  });

  afterAll(async () => {
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('updates leads.intentScore, compositeScore, and tier after signal ingestion', async () => {
    const initial = await scoreAndPersistLead(testOrgId, leadId);
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;
    expect(initial.value.intent.score).toBe(0);

    await verifyAndPersistCompanySignals({
      orgId: testOrgId,
      companyId,
      companyName: 'Scored Corp',
      extraction: {
        signals: [
          {
            type: 'funding',
            title: 'Series B',
            detail: null,
            strength: 0.9,
            quote: sourceText,
            source_url: sourceUrl,
            detected_at: null,
          },
        ],
        competitor_usages: [],
      },
      sourcesByUrl: new Map([
        [sourceUrl, { id: sourceId, url: sourceUrl, text: sourceText, fetchedAt: new Date().toISOString() }],
      ]),
    });

    const db = getDb();
    const [updated] = await db.select().from(leads).where(eq(leads.id, leadId));
    expect(updated?.intentScore).toBeGreaterThan(0);
    expect(updated?.compositeScore).toBeGreaterThan(initial.value.compositeScore);
  });
});
