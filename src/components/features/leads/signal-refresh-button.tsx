'use client';

import { useState } from 'react';
import { NavyPill } from '@/components/glass';

export interface SignalRefreshButtonProps {
  companyId?: string;
  initialLastRefreshed?: string | null;
}

export function SignalRefreshButton({
  companyId,
  initialLastRefreshed = null,
}: SignalRefreshButtonProps) {
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(initialLastRefreshed);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function handleRefresh() {
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch('/api/signals/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(companyId ? { companyId } : {}),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data?.error?.message ?? 'Refresh failed.');
      } else {
        setLastRefreshed(data?.lastRefreshed ?? new Date().toISOString());
        setStatus(`Saved ${data?.signalsSaved ?? 0} signal(s)`);
      }
    } catch {
      setStatus('Network error while refreshing signals.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-xs text-[var(--text-secondary)]">
        Last refreshed: {lastRefreshed ? new Date(lastRefreshed).toLocaleString() : 'Never'}
      </span>
      {status ? <span className="text-xs text-[var(--text-secondary)]">{status}</span> : null}
      <NavyPill type="button" size="sm" onClick={handleRefresh} disabled={loading}>
        {loading ? 'Refreshing…' : 'Refresh Signals'}
      </NavyPill>
    </div>
  );
}
