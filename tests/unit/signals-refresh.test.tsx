import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SignalRefreshBar } from '@/components/features/signals';
import { GET as cronSignalsGet } from '@/app/api/cron/signals/route';
import { POST as refreshSignalsPost } from '@/app/api/signals/refresh/route';

describe('P10/10b signals refresh & cron', () => {
  it('renders SignalRefreshBar with Last refreshed, signal count badge, and Refresh Signals button', () => {
    const htmlNever = renderToStaticMarkup(
      <SignalRefreshBar initialLastRefreshedAt={null} signalCount={0} />,
    );
    expect(htmlNever).toContain('Last refreshed:');
    expect(htmlNever).toContain('Never');
    expect(htmlNever).toContain('0 signals');
    expect(htmlNever).toContain('Refresh Signals');

    const ts = '2026-12-05T12:00:00.000Z';
    const htmlTs = renderToStaticMarkup(
      <SignalRefreshBar initialLastRefreshedAt={ts} signalCount={4} companyId="comp-1" />,
    );
    expect(htmlTs).toContain(ts);
    expect(htmlTs).toContain('4 signals');
  });

  it('rejects /api/cron/signals when CRON_SECRET is missing or unauthorized', async () => {
    const res = await cronSignalsGet(
      new Request('http://localhost/api/cron/signals', {
        headers: { authorization: 'Bearer wrong-secret' },
      }),
    );
    expect(res.ok).toBe(false);
    expect([401, 424]).toContain(res.status);
  });

  it('rejects /api/signals/refresh when unauthenticated or invalid body', async () => {
    const res = await refreshSignalsPost(
      new Request('http://localhost/api/signals/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ extra: true }),
      }),
    );
    expect(res.ok).toBe(false);
  });
});
