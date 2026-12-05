import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { companies, organizations, people } from '@/lib/db/schema';
import {
  findWarmPathsInProjection,
  getFounderProfile,
  loadOrgGraphProjectionFromPostgres,
  saveFounderProfile,
} from '@/lib/graph';

describe('P9/9c founder profile & warm-intro projection integration (live Postgres)', () => {
  beforeAll(() => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  });

  it('persists founder_profile and resolves 2-hop warm path via shared employer', async () => {
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: 'P9c Founder Profile Org' })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to insert org');

    const userId = '00000000-0000-4000-8000-000000000077';
    const [targetCompany] = await db
      .insert(companies)
      .values({ orgId: org.id, name: 'Acme Cloud', domain: 'acme.example' })
      .returning({ id: companies.id });
    if (!targetCompany) throw new Error('Failed to insert targetCompany');

    const [stripeCompany] = await db
      .insert(companies)
      .values({ orgId: org.id, name: 'Stripe', domain: 'stripe.com' })
      .returning({ id: companies.id });
    if (!stripeCompany) throw new Error('Failed to insert stripeCompany');

    const [buyer] = await db
      .insert(people)
      .values({
        orgId: org.id,
        companyId: targetCompany.id,
        fullName: 'Priya Nair',
        title: 'VP Engineering',
      })
      .returning({ id: people.id });
    if (!buyer) throw new Error('Failed to insert buyer');

    const saved = await saveFounderProfile(org.id, userId, {
      fullName: 'Alex Founder',
      linkedinUrl: null,
      employers: [{ company: 'Stripe', title: 'Staff Eng', start_year: 2019, end_year: 2022 }],
      schools: [{ school: 'MIT', degree: 'BS CS', start_year: 2015, end_year: 2019 }],
      senderName: 'Alex',
      senderEmail: 'alex@icpilot.example',
      physicalAddress: '100 Main St, SF, CA',
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok || !saved.value.id) return;

    const reloaded = await getFounderProfile(org.id, userId);
    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) {
      expect(reloaded.value.employers[0]?.company).toBe('Stripe');
      expect(reloaded.value.schools[0]?.school).toBe('MIT');
    }

    const projRes = await loadOrgGraphProjectionFromPostgres(org.id);
    expect(projRes.ok).toBe(true);
    if (!projRes.ok) return;

    // Add target buyer's prior employment at the founder's Stripe employer node
    const stripeNodeId = `employer:${org.id}:stripe`;
    projRes.value.previouslyEmployedAt.push({
      fromId: buyer.id,
      toId: stripeNodeId,
      props: { title: 'Eng Manager' },
    });

    const paths = findWarmPathsInProjection(projRes.value, {
      founderId: `founder:${saved.value.id}`,
      companyId: targetCompany.id,
    });
    expect(paths).toHaveLength(1);
    expect(paths[0]?.person).toBe('Priya Nair');
    expect(paths[0]?.sharedType).toBe('Company');
    expect(paths[0]?.sharedName).toBe('Stripe');
  });
});
