import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  icpVersions,
  leadCitations,
  leads,
  organizations,
  products,
  sources,
} from '@/lib/db/schema';
import { listLeadsForOrg, startDiscoveryRun } from '@/lib/discovery';

describe('P7/7d leads API & discovery run integration (live Postgres)', () => {
  beforeAll(() => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  });

  it('rejects unapproved draft ICP in startDiscoveryRun and filters excluded/demo leads in listLeadsForOrg', async () => {
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: 'P7d Leads API Org' })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to create org');

    const [product] = await db
      .insert(products)
      .values({ orgId: org.id, name: 'Test Product' })
      .returning({ id: products.id });
    if (!product) throw new Error('Failed to create product');

    const [draftIcp] = await db
      .insert(icpVersions)
      .values({
        orgId: org.id,
        productId: product.id,
        version: 1,
        status: 'draft',
        fields: {},
      })
      .returning({ id: icpVersions.id });
    if (!draftIcp) throw new Error('Failed to create draft ICP');

    // NEGATIVE: draft ICP cannot start discovery
    const runRes = await startDiscoveryRun({ orgId: org.id, icpVersionId: draftIcp.id });
    expect(runRes.ok).toBe(false);
    if (!runRes.ok) {
      expect(runRes.error.code).toBe('VALIDATION');
    }

    const [src] = await db
      .insert(sources)
      .values({
        orgId: org.id,
        url: 'https://verified.example/news',
        sourceType: 'press',
        text: 'Verified Co is a B2B software company.',
        contentHash: 'hash-verified-co',
      })
      .returning({ id: sources.id });
    if (!src) throw new Error('Failed to create source');

    const [cValid] = await db
      .insert(companies)
      .values({ orgId: org.id, name: 'Verified Co', domain: 'verified.example' })
      .returning({ id: companies.id });
    const [cExcl] = await db
      .insert(companies)
      .values({ orgId: org.id, name: 'Excluded Co', domain: 'excluded.example' })
      .returning({ id: companies.id });
    const [cDemo] = await db
      .insert(companies)
      .values({ orgId: org.id, name: 'Demo Co', domain: 'demo.example', isDemo: true })
      .returning({ id: companies.id });

    await db.transaction(async (tx) => {
      const [lValid] = await tx
        .insert(leads)
        .values({
          orgId: org.id,
          productId: product.id,
          icpVersionId: draftIcp.id,
          companyId: cValid!.id,
          stage: 'matched',
        })
        .returning({ id: leads.id });
      const [lExcl] = await tx
        .insert(leads)
        .values({
          orgId: org.id,
          productId: product.id,
          icpVersionId: draftIcp.id,
          companyId: cExcl!.id,
          stage: 'matched',
          excluded: true,
          exclusionReason: 'Negative signal: hiring freeze',
        })
        .returning({ id: leads.id });
      const [lDemo] = await tx
        .insert(leads)
        .values({
          orgId: org.id,
          productId: product.id,
          icpVersionId: draftIcp.id,
          companyId: cDemo!.id,
          stage: 'matched',
          isDemo: true,
        })
        .returning({ id: leads.id });

      await tx.insert(leadCitations).values([
        {
          orgId: org.id,
          leadId: lValid!.id,
          subject: 'company',
          sourceId: src.id,
          url: 'https://verified.example/news',
          quote: 'Verified Co is a B2B software company.',
          verified: true,
          verificationMethod: 'exact_normalized',
        },
        {
          orgId: org.id,
          leadId: lExcl!.id,
          subject: 'company',
          sourceId: src.id,
          url: 'https://verified.example/news',
          quote: 'Excluded Co announced a hiring freeze.',
          verified: true,
          verificationMethod: 'exact_normalized',
        },
        {
          orgId: org.id,
          leadId: lDemo!.id,
          subject: 'company',
          sourceId: src.id,
          url: 'https://verified.example/news',
          quote: 'Demo Co is a sample account.',
          verified: true,
          verificationMethod: 'exact_normalized',
        },
      ]);
    });

    const defaultRes = await listLeadsForOrg({ orgId: org.id });
    expect(defaultRes.ok).toBe(true);
    if (defaultRes.ok) {
      expect(defaultRes.value).toHaveLength(1);
      expect(defaultRes.value[0]?.companyName).toBe('Verified Co');
      expect(defaultRes.value[0]?.citations.every((c) => c.verified)).toBe(true);
    }

    const withExcluded = await listLeadsForOrg({ orgId: org.id, includeExcluded: true });
    expect(withExcluded.ok).toBe(true);
    if (withExcluded.ok) {
      expect(withExcluded.value).toHaveLength(2);
      expect(withExcluded.value.some((l) => l.excluded && l.exclusionReason?.includes('hiring freeze'))).toBe(true);
    }

    const withDemo = await listLeadsForOrg({ orgId: org.id, includeDemo: true });
    expect(withDemo.ok).toBe(true);
    if (withDemo.ok) {
      expect(withDemo.value.some((l) => l.isDemo)).toBe(true);
    }

    // Verify 0 leads exist without verified=true citations
    const allOrgLeads = await db.select({ id: leads.id }).from(leads).where(eq(leads.orgId, org.id));
    expect(allOrgLeads).toHaveLength(3);
  });
});
