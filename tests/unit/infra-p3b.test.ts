import { beforeEach, describe, expect, it } from 'vitest';
import { GET as cronJobsTick } from '@/app/api/cron/jobs-tick/route';
import { buildCacheKey } from '@/lib/cache';
import { isQuotaExceeded } from '@/lib/quota';
import { createRateLimiter } from '@/lib/rate-limit';

describe('P3/3b unit tests', () => {
  beforeEach(() => {
    delete process.env.CRON_SECRET;
  });

  it('token-bucket rate limiter allows burst, rejects when empty, and refills over time', () => {
    const limiter = createRateLimiter({ capacity: 2, refillPerSecond: 1 });
    const t0 = 1_000_000;

    const r1 = limiter.consume('k1', 1, t0);
    expect(r1.ok).toBe(true);

    const r2 = limiter.consume('k1', 1, t0);
    expect(r2.ok).toBe(true);

    const r3 = limiter.consume('k1', 1, t0);
    expect(r3.ok).toBe(false);
    if (!r3.ok) {
      expect(r3.error.code).toBe('RATE_LIMITED');
      expect(Number(r3.error.details?.retryAfterMs)).toBeGreaterThan(0);
    }

    const r4 = limiter.consume('k1', 1, t0 + 1100);
    expect(r4.ok).toBe(true);
  });

  it('buildCacheKey normalizes whitespace and casing deterministically', () => {
    const k1 = buildCacheKey(' Tavily ', '  AI   GTM  Engine ');
    const k2 = buildCacheKey('tavily', 'ai gtm engine');
    expect(k1).toBe(k2);
    expect(k1).toHaveLength(64);
  });

  it('isQuotaExceeded enforces exact 90% boundary', () => {
    expect(isQuotaExceeded(89, 100)).toBe(false);
    expect(isQuotaExceeded(90, 100)).toBe(true);
    expect(isQuotaExceeded(95, 100)).toBe(true);
    expect(isQuotaExceeded(0, 0)).toBe(true);
  });

  it('GET /api/cron/jobs-tick returns 424 when CRON_SECRET is unset and 401 when header is missing/wrong', async () => {
    const resUnset = await cronJobsTick(new Request('http://localhost/api/cron/jobs-tick'));
    expect(resUnset.status).toBe(424);

    process.env.CRON_SECRET = 'super-secret-cron-token';
    const resMissing = await cronJobsTick(new Request('http://localhost/api/cron/jobs-tick'));
    expect(resMissing.status).toBe(401);

    const resWrong = await cronJobsTick(
      new Request('http://localhost/api/cron/jobs-tick', {
        headers: { authorization: 'Bearer wrong-token' },
      }),
    );
    expect(resWrong.status).toBe(401);
  });
});
