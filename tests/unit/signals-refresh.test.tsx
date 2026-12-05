import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SignalRefreshButton } from '@/components/features/leads/signal-refresh-button';
import { GET as cronSignalsGet } from '@/app/api/cron/signals/route';

describe('P10/10b signals refresh & cron', () => {
  it('renders SignalRefreshButton with Last refreshed and Refresh Signals', () => {
    const html = renderToStaticMarkup(
      <SignalRefreshButton companyId="comp-1" initialLastRefreshed={null} />,
    );
    expect(html).toContain('Last refreshed:');
    expect(html).toContain('Never');
    expect(html).toContain('Refresh Signals');
  });

  it('rejects /api/cron/signals when CRON_SECRET is missing or unauthorized', async () => {
    const res = await cronSignalsGet(
      new Request('http://localhost/api/cron/signals', {
        headers: { authorization: 'Bearer wrong-secret' },
      }),
    );
    expect(res.ok).toBe(false);
  });
});
