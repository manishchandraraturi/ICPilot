import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { companies, competitors, organizations, products, signals, sources } from '@/lib/db/schema';
import { verifyAndPersistCompanySignals } from '@/lib/signals';

describe('P10/10a verifyAndPersistCompanySignals integration (live Postgres)', () => {
  let testOrgId: string;
  let companyId: string;
  let sourceId: string;

  const sourceUrl = 'https://acme.example/careers';
  const sourceText =
    'Acme Cloud is hiring a VP of Revenue Operations. Acme Cloud currently uses LegacyCRM for outbound sequences and is evaluating replacements ahead of Q4 renewal.';
  const fetchedAt = new Date().toISOString();

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();

    const [org] = await db
      .insert(organizations)
      .values({ name: `Signals Store Test Org ${Date.now()}` })
      .returning();
    if (!org) throw new Error('Failed to create org');
    testOrgId = org.id;

    const [prod] = await db
      .insert(products)
      .values({ orgId: testOrgId, name: 'ICPilot' })
      .returning();
    if (!prod) throw new Error('Failed to create product');

    const [comp] = await db
      .insert(companies)
      .values({ orgId: testOrgId, name: 'Acme Cloud', domain: 'acme.example' })
      .returning();
    if (!comp) throw new Error('Failed to create company');
    companyId = comp.id;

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
        url: sourceUrl,
        sourceType: 'job_posting',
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

  it('stores verified signals, drops fabricated quotes, deduplicates on re-run, and verifies USES edge', async () => {
    const sourcesByUrl = new Map([[sourceUrl, { id: sourceId, url: sourceUrl, text: sourceText, fetchedAt }]]);
    const extraction = {
      signals: [
        {
          type: 'job_posting' as const,
          title: 'Hiring VP of Revenue Operations',
          detail: null,
          strength: 0.85,
          quote: 'Acme Cloud is hiring a VP of Revenue Operations.',
          source_url: sourceUrl,
          detected_at: null,
        },
        {
          type: 'renewal_window' as const,
          title: 'Q4 renewal evaluation',
          detail: null,
          strength: 0.9,
          quote: 'Acme Cloud currently uses LegacyCRM for outbound sequences and is evaluating replacements ahead of Q4 renewal.',
          source_url: sourceUrl,
          detected_at: null,
        },
        {
          type: 'funding' as const,
          title: 'Fabricated Series C',
          detail: null,
          strength: 0.95,
          quote: 'Acme Cloud raised $100M Series C yesterday.',
          source_url: sourceUrl,
          detected_at: null,
        },
      ],
      competitor_usages: [
        {
          competitor_name: 'LegacyCRM',
          quote: 'Acme Cloud currently uses LegacyCRM for outbound sequences.',
          source_url: sourceUrl,
        },
      ],
    };

    const first = await verifyAndPersistCompanySignals({
      orgId: testOrgId,
      companyId,
      companyName: 'Acme Cloud',
      extraction,
      sourcesByUrl,
    });

    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.savedSignals).toHaveLength(2);
    expect(first.value.rejectedSignalsCount).toBe(1);
    expect(first.value.verifiedUsesEdges).toHaveLength(1);
    expect(first.value.verifiedUsesEdges[0]?.competitorName).toBe('LegacyCRM');

    const second = await verifyAndPersistCompanySignals({
      orgId: testOrgId,
      companyId,
      companyName: 'Acme Cloud',
      extraction,
      sourcesByUrl,
    });

    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value.savedSignals).toHaveLength(0);

    const db = getDb();
    const rows = await db.select().from(signals).where(eq(signals.companyId, companyId));
    expect(rows).toHaveLength(2);
  });
});
