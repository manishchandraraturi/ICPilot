import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as schema from '@/lib/db/schema';
import { seedDemoDataset } from '@/lib/demo/seed-loader';
import { createTestPool } from './db-test-helper';

describe('demo seed Postgres integration', () => {
  let pool: Pool;

  beforeAll(() => {
    pool = createTestPool();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('seeds idempotently with is_demo = true everywhere and verified citations', async () => {
    const db = drizzle(pool, { schema });

    const run1 = await seedDemoDataset(db);
    expect(run1.ok).toBe(true);
    const run2 = await seedDemoDataset(db);
    expect(run2.ok).toBe(true);

    if (!run1.ok || !run2.ok) {
      return;
    }

    expect(run2.value.leadsCount).toBe(run1.value.leadsCount);
    const orgId = run2.value.orgId;

    const seededLeads = await db
      .select({ id: schema.leads.id, isDemo: schema.leads.isDemo })
      .from(schema.leads)
      .where(eq(schema.leads.orgId, orgId));

    expect(seededLeads).toHaveLength(4);
    expect(seededLeads.every((l) => l.isDemo === true)).toBe(true);

    const verifiedCitations = await pool.query<{ lead_id: string }>(
      `select distinct lead_id from lead_citations where org_id = $1 and verified = true`,
      [orgId],
    );
    expect(verifiedCitations.rows).toHaveLength(4);
  });
});
