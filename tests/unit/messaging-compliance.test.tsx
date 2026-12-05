import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  appendComplianceFooter,
  createDryRunEmailProvider,
  signUnsubscribeToken,
  validateRecipientForDispatchMode,
  verifyEmailWebhookSignature,
  verifyUnsubscribeToken,
} from '@/lib/messaging';

describe('P13 messaging providers, compliance, dispatch mode, and webhooks', () => {
  it('dry_run provider sends with zero network calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const provider = createDryRunEmailProvider();
    const res = await provider.send({
      to: 'priya@acme.example',
      from: 'founder@icpilot.ai',
      subject: 'Hello',
      text: 'Body',
      headers: {},
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.provider).toBe('dry_run');
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('signs/verifies unsubscribe tokens and appends compliance footer + headers', () => {
    const token = signUnsubscribeToken(
      { orgId: 'org-1', email: 'Priya@Acme.Example' },
      'test-secret',
    );
    const verified = verifyUnsubscribeToken(token, 'test-secret');
    expect(verified.ok).toBe(true);
    if (verified.ok) {
      expect(verified.value.email).toBe('priya@acme.example');
    }

    const tampered = verifyUnsubscribeToken(`${token}tamper`, 'test-secret');
    expect(tampered.ok).toBe(false);

    const out = appendComplianceFooter({
      body: 'Hi Priya',
      physicalAddress: '548 Market St, SF',
      unsubscribeUrl: `https://app.icpilot.ai/api/unsubscribe?token=${token}`,
    });
    expect(out.text).toContain('548 Market St, SF');
    expect(out.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });

  it('enforces sandbox allowlist and blocks demo leads in sandbox/live', () => {
    const demoBlocked = validateRecipientForDispatchMode({
      mode: 'sandbox',
      recipientEmail: 'allowed@example.com',
      isDemoLead: true,
      sandboxAllowlist: ['allowed@example.com'],
    });
    expect(demoBlocked.ok).toBe(false);

    const notAllowlisted = validateRecipientForDispatchMode({
      mode: 'sandbox',
      recipientEmail: 'stranger@example.com',
      isDemoLead: false,
      sandboxAllowlist: ['allowed@example.com'],
    });
    expect(notAllowlisted.ok).toBe(false);

    const okSandbox = validateRecipientForDispatchMode({
      mode: 'sandbox',
      recipientEmail: 'allowed@example.com',
      isDemoLead: false,
      sandboxAllowlist: ['allowed@example.com'],
    });
    expect(okSandbox.ok).toBe(true);
  });

  it('verifies webhook HMAC signature and rejects stale timestamps (>10 min)', () => {
    const secret = 'wh-secret';
    const rawBody = JSON.stringify({ eventType: 'delivered' });
    const sig = createHmac('sha256', secret).update(rawBody).digest('hex');
    const nowMs = 1_700_000_000_000;
    const freshTs = String(Math.floor(nowMs / 1000));
    const staleTs = String(Math.floor(nowMs / 1000) - 700);

    expect(
      verifyEmailWebhookSignature({
        rawBody,
        signatureHeader: sig,
        timestampHeader: freshTs,
        secret,
        nowMs,
      }).ok,
    ).toBe(true);

    expect(
      verifyEmailWebhookSignature({
        rawBody,
        signatureHeader: sig,
        timestampHeader: staleTs,
        secret,
        nowMs,
      }).ok,
    ).toBe(false);

    expect(
      verifyEmailWebhookSignature({
        rawBody,
        signatureHeader: 'bad-sig',
        timestampHeader: freshTs,
        secret,
        nowMs,
      }).ok,
    ).toBe(false);
  });
});
