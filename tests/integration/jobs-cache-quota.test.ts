import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCacheKey, getCachedJson, setCachedJson } from '@/lib/cache';
import { getDb } from '@/lib/db/client';
import { organizations } from '@/lib/db/schema/tenancy';
import { createJob, getJob, runJobStep } from '@/lib/jobs';
import { checkAndConsumeQuota } from '@/lib/quota';

const testOrgId = randomUUID();

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P3b Integration Org',
  });
});

afterAll(async () => {
  const db = getDb();
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P3/3b Postgres integration: jobs, cache, quota', () => {
  it('resumes a 3-step noop_demo job across simulated cutoffs and is idempotent when done', async () => {
    const created = await createJob({
      orgId: testOrgId,
      type: 'noop_demo',
      total: 3,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const jobId = created.value.id;

    const step1 = await runJobStep({ orgId: testOrgId, jobId });
    expect(step1.ok).toBe(true);
    if (step1.ok) {
      expect(step1.value.done).toBe(false);
      expect(step1.value.progress).toBe(1);
      expect(step1.value.job.cursor).toEqual({ nextIndex: 1 });
    }

    const step2 = await runJobStep({ orgId: testOrgId, jobId });
    expect(step2.ok).toBe(true);
    if (step2.ok) {
      expect(step2.value.done).toBe(false);
      expect(step2.value.progress).toBe(2);
    }

    const step3 = await runJobStep({ orgId: testOrgId, jobId });
    expect(step3.ok).toBe(true);
    if (step3.ok) {
      expect(step3.value.done).toBe(true);
      expect(step3.value.progress).toBe(3);
      expect(step3.value.job.status).toBe('done');
    }

    const step4 = await runJobStep({ orgId: testOrgId, jobId });
    expect(step4.ok).toBe(true);
    if (step4.ok) {
      expect(step4.value.done).toBe(true);
      expect(step4.value.progress).toBe(3);
    }

    const fetched = await getJob(testOrgId, jobId);
    expect(fetched.ok).toBe(true);
  });

  it('stores and retrieves api_cache hits and returns null on expired TTL', async () => {
    const hitKey = buildCacheKey('tavily', `hit-${testOrgId}`);
    await setCachedJson({
      key: hitKey,
      orgId: testOrgId,
      value: { items: ['a', 'b'] },
      ttlMs: 60_000,
    });
    const hit = await getCachedJson<{ items: string[] }>(hitKey, testOrgId);
    expect(hit).toEqual({ items: ['a', 'b'] });

    const expiredKey = buildCacheKey('tavily', `expired-${testOrgId}`);
    await setCachedJson({
      key: expiredKey,
      orgId: testOrgId,
      value: { stale: true },
      ttlMs: -1000,
    });
    const miss = await getCachedJson<{ stale: boolean }>(expiredKey, testOrgId);
    expect(miss).toBeNull();
  });

  it('enforces 90% monthly quota refusal with rollback', async () => {
    const okRes = await checkAndConsumeQuota({
      orgId: testOrgId,
      provider: 'hunter',
      units: 9,
      limitOverride: 10,
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.value.used).toBe(9);
      expect(okRes.value.remaining).toBe(0);
    }

    const refused = await checkAndConsumeQuota({
      orgId: testOrgId,
      provider: 'hunter',
      units: 1,
      limitOverride: 10,
    });
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.error.code).toBe('RATE_LIMITED');
    }
  });
});
