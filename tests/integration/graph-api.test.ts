import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { organizations, companies } from '@/lib/db/schema';
import { findWarmPathsInProjection, loadOrgGraphProjectionFromPostgres } from '@/lib/graph';

describe('Graph API & Postgres Projection Integration', () => {
  let testOrgId: string;
  let companyId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: `Graph API Test Org ${Date.now()}` })
      .returning();
    if (!org) throw new Error('Failed to create test org');
    testOrgId = org.id;

    const [comp] = await db
      .insert(companies)
      .values({
        orgId: testOrgId,
        name: 'TargetCo',
        domain: 'targetco.example',
      })
      .returning();
    if (!comp) throw new Error('Failed to create test company');
    companyId = comp.id;
  });

  afterAll(async () => {
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('loads org graph projection from live Postgres and returns empty warm paths when no bridge exists', async () => {
    const projRes = await loadOrgGraphProjectionFromPostgres(testOrgId);
    expect(projRes.ok).toBe(true);
    if (!projRes.ok) return;

    expect(projRes.value.companies.some((c) => c.id === companyId)).toBe(true);
    const paths = findWarmPathsInProjection(projRes.value, {
      founderId: '00000000-0000-0000-0000-000000000000',
      companyId,
    });
    expect(paths).toEqual([]);
  });
});
