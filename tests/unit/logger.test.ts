import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger, createRequestLogger, maskEmails, sanitizeForLog } from '@/lib/logger';

function createMemoryDestination(): { stream: { write(msg: string): void }; lines: string[] } {
  const lines: string[] = [];
  const writable = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(String(chunk));
      callback();
    },
  });
  return {
    stream: {
      write(msg: string) {
        writable.write(msg);
      },
    },
    lines,
  };
}

describe('logger redaction and email masking', () => {
  it('redacts secret keys recursively and masks email addresses in sanitizeForLog', () => {
    const payload = {
      apiKey: 'raw-api-key-123',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-secret-456',
      password: 'hunter2-password',
      token: 'bearer-token-789',
      secret: 'top-secret-xyz',
      nested: {
        clientSecret: 'nested-secret-000',
        contactEmail: 'alice@acme.example',
      },
      summary: 'Contacted alice@acme.example and bob.ops@example.com',
    };

    const sanitized = sanitizeForLog(payload) as Record<string, unknown>;
    const serialized = JSON.stringify(sanitized);

    expect(sanitized.apiKey).toBe('[REDACTED]');
    expect(sanitized.SUPABASE_SERVICE_ROLE_KEY).toBe('[REDACTED]');
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.token).toBe('[REDACTED]');
    expect(sanitized.secret).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).clientSecret).toBe('[REDACTED]');

    expect(serialized).not.toContain('raw-api-key-123');
    expect(serialized).not.toContain('service-role-secret-456');
    expect(serialized).not.toContain('hunter2-password');
    expect(serialized).not.toContain('bearer-token-789');
    expect(serialized).not.toContain('top-secret-xyz');
    expect(serialized).not.toContain('nested-secret-000');
    expect(serialized).not.toContain('alice@acme.example');
    expect(serialized).not.toContain('bob.ops@example.com');
    expect(serialized).toContain('email:');
  });

  it('produces deterministic masked hashes for the same email regardless of case', () => {
    const lower = maskEmails('alice@acme.example');
    const upper = maskEmails('ALICE@ACME.EXAMPLE');

    expect(lower).toMatch(/^email:[0-9a-f]{8}$/);
    expect(lower).toBe(upper);
  });

  it('redacts secrets and masks emails in serialized pino JSON log lines', () => {
    const { stream, lines } = createMemoryDestination();
    const testLogger = createLogger(stream);
    const reqLogger = createRequestLogger(
      { requestId: 'req-123', orgId: 'org-456', runId: 'run-789' },
      testLogger,
    );

    reqLogger.info(
      {
        apiKey: 'live-secret-api-key',
        SUPABASE_SERVICE_ROLE_KEY: 'live-service-role-secret',
        password: 'plain-password-value',
        token: 'plain-token-value',
        secret: 'plain-secret-value',
        recipient: 'alice@acme.example',
      },
      'Sending preview for alice@acme.example',
    );

    expect(lines).toHaveLength(1);
    const rawLine = lines[0] ?? '';
    const parsed = JSON.parse(rawLine) as Record<string, unknown>;

    expect(parsed.requestId).toBe('req-123');
    expect(parsed.orgId).toBe('org-456');
    expect(parsed.runId).toBe('run-789');
    expect(parsed.apiKey).toBe('[REDACTED]');
    expect(parsed.SUPABASE_SERVICE_ROLE_KEY).toBe('[REDACTED]');
    expect(parsed.password).toBe('[REDACTED]');
    expect(parsed.token).toBe('[REDACTED]');
    expect(parsed.secret).toBe('[REDACTED]');

    expect(rawLine).not.toContain('live-secret-api-key');
    expect(rawLine).not.toContain('live-service-role-secret');
    expect(rawLine).not.toContain('plain-password-value');
    expect(rawLine).not.toContain('plain-token-value');
    expect(rawLine).not.toContain('plain-secret-value');
    expect(rawLine).not.toContain('alice@acme.example');
    expect(String(parsed.msg)).toContain('email:');
  });
});
