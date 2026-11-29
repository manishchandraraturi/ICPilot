import { describe, expect, it } from 'vitest';
import { AppError, errorToJson, toHttpStatus, type ErrorCode } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

describe('result helpers', () => {
  it('constructs ok results', () => {
    const res: Result<number> = ok(42);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value).toBe(42);
    }
  });

  it('constructs err results', () => {
    const failure = new AppError('NOT_FOUND', 'Lead missing');
    const res: Result<number> = err(failure);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe(failure);
      expect(res.error.code).toBe('NOT_FOUND');
    }
  });
});

describe('AppError and HTTP status mapping', () => {
  const cases: Array<[ErrorCode, number]> = [
    ['VALIDATION', 400],
    ['UNAUTHENTICATED', 401],
    ['CREDITS_EXHAUSTED', 402],
    ['FORBIDDEN', 403],
    ['NOT_FOUND', 404],
    ['NOT_CONFIGURED', 424],
    ['RATE_LIMITED', 429],
    ['UPSTREAM', 502],
    ['INTERNAL', 500],
  ];

  it.each(cases)('maps %s to HTTP %i', (code, expectedStatus) => {
    expect(toHttpStatus(code)).toBe(expectedStatus);
  });

  it('serializes AppError without stack traces or internal details', () => {
    const error = new AppError('UPSTREAM', 'Provider request failed', {
      details: { rawToken: 'should-not-serialize' },
      cause: new Error('Internal socket trace'),
    });

    expect(error).toBeInstanceOf(Error);
    expect(error.details).toEqual({ rawToken: 'should-not-serialize' });
    expect(error.cause).toBeInstanceOf(Error);

    const json = errorToJson(error);
    expect(json).toEqual({
      ok: false,
      error: {
        code: 'UPSTREAM',
        message: 'Provider request failed',
      },
    });
    expect(JSON.stringify(json)).not.toContain('should-not-serialize');
    expect(JSON.stringify(json)).not.toContain('Internal socket trace');
  });
});
