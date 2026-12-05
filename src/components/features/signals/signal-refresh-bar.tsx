'use client';

import { useState } from 'react';
import { Badge, Chip } from '@/components/glass';

export interface SignalRefreshBarProps {
  initialLastRefreshedAt: string | null;
  signalCount: number;
  companyId?: string;
  onRefreshed?: (result: { lastRefreshedAt: string; newSignals: number }) => void;
}

export function SignalRefreshBar({
  initialLastRefreshedAt,
  signalCount,
  companyId,
  onRefreshed,
}: SignalRefreshBarProps) {
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(initialLastRefreshedAt);
  const [count, setCount] = useState<number>(signalCount);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleRefresh() {
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch('/api/signals/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(companyId ? { companyId } : {}),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage(json?.error?.message ?? 'Refresh failed.');
        return;
      }
      const data = json?.data ?? json;
      const nextTs = data?.lastRefreshedAt ?? new Date().toISOString();
      const added = Number(data?.newSignals ?? 0);
      setLastRefreshedAt(nextTs);
      setCount((prev) => prev + added);
      setMessage(added > 0 ? `Added ${added} new signal(s)` : 'Up to date');
      onRefreshed?.({ lastRefreshedAt: nextTs, newSignals: added });
    } catch {
      setMessage('Network error while refreshing signals.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-xs text-[var(--text-secondary)]">
        Last refreshed: {lastRefreshedAt ? new Date(lastRefreshedAt).toISOString() : 'Never'}
      </span>
      <Badge tone="info">{count} signals</Badge>
      {message ? <span className="text-xs text-[var(--text-secondary)]">{message}</span> : null}
      <Chip asButton onClick={handleRefresh} disabled={loading}>
        {loading ? 'Refreshing…' : 'Refresh Signals'}
      </Chip>
    </div>
  );
}
