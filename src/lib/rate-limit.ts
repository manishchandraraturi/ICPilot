import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

export interface RateLimiterOptions {
  capacity: number;
  refillPerSecond: number;
}

export interface RateLimitConsumeResult {
  remaining: number;
  retryAfterMs: number;
}

export interface RateLimiter {
  consume(key: string, tokens?: number, nowMs?: number): Result<RateLimitConsumeResult, AppError>;
}

interface BucketState {
  tokens: number;
  lastRefillMs: number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { capacity, refillPerSecond } = options;
  const buckets = new Map<string, BucketState>();

  return {
    consume(
      key: string,
      tokens = 1,
      nowMs = Date.now(),
    ): Result<RateLimitConsumeResult, AppError> {
      const existing = buckets.get(key) ?? { tokens: capacity, lastRefillMs: nowMs };
      const elapsedSec = Math.max(0, (nowMs - existing.lastRefillMs) / 1000);
      const refilled = Math.min(capacity, existing.tokens + elapsedSec * refillPerSecond);

      if (refilled >= tokens) {
        const remaining = refilled - tokens;
        buckets.set(key, { tokens: remaining, lastRefillMs: nowMs });
        return ok({ remaining, retryAfterMs: 0 });
      }

      buckets.set(key, { tokens: refilled, lastRefillMs: nowMs });
      const deficit = tokens - refilled;
      const retryAfterMs = refillPerSecond > 0 ? Math.ceil((deficit / refillPerSecond) * 1000) : 1000;
      return err(
        new AppError('RATE_LIMITED', 'Rate limit exceeded', {
          details: { retryAfterMs },
        }),
      );
    },
  };
}

export const authRateLimiter = createRateLimiter({ capacity: 20, refillPerSecond: 1 });
export const llmRateLimiter = createRateLimiter({ capacity: 60, refillPerSecond: 2 });
export const enrichmentRateLimiter = createRateLimiter({ capacity: 30, refillPerSecond: 1 });
