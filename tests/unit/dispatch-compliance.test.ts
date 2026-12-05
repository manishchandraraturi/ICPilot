import { describe, expect, it } from 'vitest';
import { appendCanSpamFooter, buildListUnsubscribeHeaders } from '@/lib/dispatch';
import { POST as dispatchPost } from '@/app/api/outreach/dispatch/route';

describe('P13 CAN-SPAM compliance, List-Unsubscribe, and dispatch validation', () => {
  it('appends CAN-SPAM physical address and unsubscribe URL', () => {
    const out = appendCanSpamFooter({
      body: 'Hello Priya,',
      physicalAddress: '123 Main St, Austin, TX',
      unsubscribeUrl: 'https://app.icpilot.ai/api/unsubscribe?orgId=o1&email=p@a.com',
    });
    expect(out).toContain('123 Main St, Austin, TX');
    expect(out).toContain('Unsubscribe: https://app.icpilot.ai/api/unsubscribe?orgId=o1&email=p@a.com');
  });

  it('builds RFC 8058 List-Unsubscribe and List-Unsubscribe-Post headers', () => {
    const headers = buildListUnsubscribeHeaders('https://app.icpilot.ai/api/unsubscribe?x=1');
    expect(headers['List-Unsubscribe']).toBe('<https://app.icpilot.ai/api/unsubscribe?x=1>');
    expect(headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });

  it('rejects unauthenticated or invalid POST /api/outreach/dispatch', async () => {
    const res = await dispatchPost(
      new Request('http://localhost/api/outreach/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: 'not-a-uuid' }),
      }),
    );
    expect(res.ok).toBe(false);
  });
});
