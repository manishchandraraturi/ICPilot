import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  competitors,
  founderProfile,
  icpVersions,
  leadCitations,
  leads,
  organizations,
  people,
  products,
  signals,
  sources,
} from '@/lib/db/schema';
import {
  applyGraphConstraints,
  isNeo4jConfigured,
  loadOrgGraphProjectionFromPostgres,
  rebuildGraphForOrg,
} from '@/lib/graph';

describe('P9/9a Postgres -> Neo4j graph projection & sync integration', () => {
  beforeAll(() => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  });

  it('projects all 6 node labels and 6 edge types from Postgres for an org', async () => {
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: 'P9a Graph Sync Org' })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to insert org');

    const [product] = await db
      .insert(products)
      .values({ orgId: org.id, name: 'ICPilot' })
      .returning({ id: products.id });
    if (!product) throw new Error('Failed to insert product');

    const [icp] = await db
      .insert(icpVersions)
      .values({ orgId: org.id, productId: product.id, version: 1, status: 'approved', fields: {} })
      .returning({ id: icpVersions.id });
    if (!icp) throw new Error('Failed to insert icp');

    const [company] = await db
      .insert(companies)
      .values({ orgId: org.id, name: 'Acme Cloud', domain: 'acme.example' })
      .returning({ id: companies.id });
    if (!company) throw new Error('Failed to insert company');

    await db.insert(people).values({
      orgId: org.id,
      companyId: company.id,
      fullName: 'Elena Vance',
      title: 'VP Engineering',
    });

    await db.insert(competitors).values({
      orgId: org.id,
      productId: product.id,
      name: 'RivalCRM',
      category: 'direct',
    });

    const [src] = await db
      .insert(sources)
      .values({
        orgId: org.id,
        url: 'https://acme.example/news',
        sourceType: 'press',
        text: 'Acme Cloud hired Elena Vance as VP Engineering.',
        contentHash: 'hash-acme-news',
      })
      .returning({ id: sources.id });
    if (!src) throw new Error('Failed to insert source');

    await db.insert(signals).values({
      orgId: org.id,
      companyId: company.id,
      sourceId: src.id,
      type: 'exec_hire',
      title: 'New VP Engineering',
    });

    await db.transaction(async (tx) => {
      const [lead] = await tx
        .insert(leads)
        .values({
          orgId: org.id,
          productId: product.id,
          icpVersionId: icp.id,
          companyId: company.id,
          stage: 'matched',
        })
        .returning({ id: leads.id });
      if (!lead) throw new Error('Failed to insert lead');
      await tx.insert(leadCitations).values({
        orgId: org.id,
        leadId: lead.id,
        subject: 'company',
        sourceId: src.id,
        url: 'https://acme.example/news',
        quote: 'Acme Cloud hired Elena Vance as VP Engineering.',
        verified: true,
        verificationMethod: 'exact_normalized',
      });
    });

    await db.insert(founderProfile).values({
      orgId: org.id,
      userId: '00000000-0000-4000-8000-000000000099',
      fullName: 'Capt Founder',
      employers: [{ company: 'Stripe', role: 'Staff Engineer' }],
      schools: [{ school: 'MIT', degree: 'BS CS' }],
    });

    const projRes = await loadOrgGraphProjectionFromPostgres(org.id);
    expect(projRes.ok).toBe(true);
    if (!projRes.ok) return;

    const p = projRes.value;
    expect(p.products).toHaveLength(1);
    expect(p.companies.length).toBeGreaterThanOrEqual(2); // Acme Cloud + Stripe
    expect(p.people).toHaveLength(2); // Elena Vance + Capt Founder
    expect(p.competitors).toHaveLength(1);
    expect(p.signals).toHaveLength(1);
    expect(p.schools).toHaveLength(1);
    expect(p.worksAt).toHaveLength(1);
    expect(p.previouslyEmployedAt).toHaveLength(1);
    expect(p.studiedAt).toHaveLength(1);
    expect(p.competesWith).toHaveLength(1);
    expect(p.matchedTo).toHaveLength(1);
    expect(p.hasSignal).toHaveLength(1);

    if (isNeo4jConfigured()) {
      const cRes = await applyGraphConstraints();
      expect(cRes.ok).toBe(true);
      const r1 = await rebuildGraphForOrg(org.id);
      const r2 = await rebuildGraphForOrg(org.id);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      if (r1.ok && r2.ok) {
        expect(r1.value.nodesSynced).toBe(r2.value.nodesSynced);
        expect(r1.value.edgesSynced).toBe(r2.value.edgesSynced);
      }
    }
  });
});
