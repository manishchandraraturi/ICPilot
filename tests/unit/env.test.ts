import { describe, expect, it } from 'vitest';
import { AppError } from '@/lib/errors';
import { parseClientEnv, parseServerEnv } from '@/lib/env';

describe('env parsing', () => {
  it('applies safe defaults when optional server env vars are omitted or empty', () => {
    const env = parseServerEnv({
      TAVILY_API_KEY: '',
      SMTP_PORT: '',
    });

    expect(env.APP_MODE).toBe('real');
    expect(env.LLM_PROVIDER).toBe('google');
    expect(env.EMBED_DIM).toBe(768);
    expect(env.DISPATCH_MODE).toBe('dry_run');
    expect(env.EMAIL_PROVIDER).toBe('smtp');
    expect(env.TAVILY_API_KEY).toBeUndefined();
    expect(env.SMTP_PORT).toBeUndefined();
  });

  it('parses client env with defaults and excludes server secrets', () => {
    const client = parseClientEnv({
      SUPABASE_SERVICE_ROLE_KEY: 'super-secret-role-key',
      GOOGLE_GENERATIVE_AI_API_KEY: 'super-secret-google-key',
    });

    expect(client.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000');
    expect(client).not.toHaveProperty('SUPABASE_SERVICE_ROLE_KEY');
    expect(client).not.toHaveProperty('GOOGLE_GENERATIVE_AI_API_KEY');
  });

  it('rejects invalid DISPATCH_MODE with a VALIDATION AppError (negative case)', () => {
    expect(() => parseServerEnv({ DISPATCH_MODE: 'yolo' })).toThrowError(AppError);

    try {
      parseServerEnv({ DISPATCH_MODE: 'yolo' });
    } catch (caught) {
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('VALIDATION');
      expect((caught as AppError).message).toContain('DISPATCH_MODE');
    }
  });

  it('rejects invalid APP_MODE and non-numeric EMBED_DIM without leaking unrelated secrets', () => {
    const secret = 'sk-secret-value-never-leak';
    let capturedMessage = '';

    try {
      parseServerEnv({
        APP_MODE: 'staging',
        EMBED_DIM: 'invalid-dim',
        GOOGLE_GENERATIVE_AI_API_KEY: secret,
      });
    } catch (caught) {
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('VALIDATION');
      capturedMessage = (caught as AppError).message;
    }

    expect(capturedMessage).toContain('APP_MODE');
    expect(capturedMessage).toContain('EMBED_DIM');
    expect(capturedMessage).not.toContain(secret);
  });
});
