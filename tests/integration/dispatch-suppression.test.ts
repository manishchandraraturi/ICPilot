import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addEmailToSuppression, isEmailSuppressed } from '@/lib/dispatch';
import { getDb } from '@/lib/db/client';
import { organizations, suppressionList } from '@/lib/db/schema';

describe('P13 suppression_list integration (live Postgres)', () => {
  let testOrgId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: `Suppression Org ${Date.now()}` })
      .returning();
    if (!org) throw new Error('Failed to create org');
    testOrgId = org.id;
  });

  afterAll(async () => {
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('stores lowercase suppression_list entry and blocks case-insensitively', async () => {
    await addEmailToSuppression({
      orgId: testOrgId,
      email: 'Priya.Nair@Acme.Example',
      reason: 'unsubscribe',
    });

    expect(await isEmailSuppressed(testOrgId, 'priya.nair@acme.example')).toBe(true);
    expect(await isEmailSuppressed(testOrgId, 'PRIYA.NAIR@ACME.EXAMPLE')).toBe(true);

    const db = getDb();
    const rows = await db
      .select()
      .from(suppressionList)
      .where(eq(suppressionList.orgId, testOrgId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.email).toBe('priya.nair@acme.example');
  });
});
