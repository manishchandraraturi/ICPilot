'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/auth/supabase-browser';
import type { AgentEventRecord, AgentEventType } from './types';

export function mergeAgentEvents(
  existing: AgentEventRecord[],
  incoming: AgentEventRecord[],
): AgentEventRecord[] {
  const byId = new Map<number, AgentEventRecord>();
  for (const ev of existing) byId.set(ev.id, ev);
  for (const ev of incoming) byId.set(ev.id, ev);
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

export function summarizeEventTelemetry(events: AgentEventRecord[]): {
  tokens: number;
  costUsd: number;
} {
  let tokens = 0;
  let costUsd = 0;
  for (const ev of events) {
    const tIn = typeof ev.data.tokensIn === 'number' ? ev.data.tokensIn : 0;
    const tOut = typeof ev.data.tokensOut === 'number' ? ev.data.tokensOut : 0;
    const cost = typeof ev.data.costUsd === 'number' ? ev.data.costUsd : 0;
    tokens += tIn + tOut;
    costUsd += cost;
  }
  return { tokens, costUsd: Number(costUsd.toFixed(6)) };
}

export interface UseAgentEventsOptions {
  runId?: string | null;
  enabled?: boolean;
  pollIntervalMs?: number;
}

export function useAgentEvents(options: UseAgentEventsOptions = {}) {
  const { runId = null, enabled = true, pollIntervalMs = 2000 } = options;
  const [events, setEvents] = useState<AgentEventRecord[]>([]);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [mode, setMode] = useState<'realtime' | 'polling' | 'idle'>('idle');
  const [error, setError] = useState<string | null>(null);
  const lastIdRef = useRef<number>(0);

  const fetchEvents = useCallback(
    async (afterId?: number) => {
      try {
        const params = new URLSearchParams();
        if (runId) params.set('runId', runId);
        if (afterId && afterId > 0) params.set('afterId', String(afterId));
        const res = await fetch(`/api/events?${params.toString()}`, {
          credentials: 'include',
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          ok: boolean;
          data?: { orgId: string; events: AgentEventRecord[] };
        };
        if (!json.ok || !json.data) return;
        setOrgId(json.data.orgId);
        if (json.data.events.length > 0) {
          setEvents((prev) => {
            const merged = mergeAgentEvents(prev, json.data!.events);
            const last = merged[merged.length - 1];
            if (last) lastIdRef.current = last.id;
            return merged;
          });
        }
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load events');
      }
    },
    [runId],
  );

  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => {
      void fetchEvents();
    }, 0);
    return () => clearTimeout(timer);
  }, [enabled, fetchEvents]);

  useEffect(() => {
    if (!enabled || !orgId) return;
    const supabase = getSupabaseBrowserClient();
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      setMode('polling');
      if (!pollTimer) {
        pollTimer = setInterval(() => {
          void fetchEvents(lastIdRef.current);
        }, pollIntervalMs);
      }
    };

    if (!supabase) {
      startPolling();
      return () => {
        if (pollTimer) clearInterval(pollTimer);
      };
    }

    const channel = supabase
      .channel(`agent-events-${orgId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'agent_events',
          filter: `org_id=eq.${orgId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          const evRunId = typeof row.run_id === 'string' ? row.run_id : null;
          if (runId && evRunId !== runId) return;
          const record: AgentEventRecord = {
            id: Number(row.id),
            orgId: String(row.org_id),
            runId: evRunId,
            ts: typeof row.ts === 'string' ? row.ts : new Date().toISOString(),
            type: row.type as AgentEventType,
            message: String(row.message ?? ''),
            data: (row.data ?? {}) as Record<string, unknown>,
          };
          setEvents((prev) => {
            const merged = mergeAgentEvents(prev, [record]);
            const last = merged[merged.length - 1];
            if (last) lastIdRef.current = last.id;
            return merged;
          });
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setMode('realtime');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          startPolling();
        }
      });

    return () => {
      if (pollTimer) clearInterval(pollTimer);
      void supabase.removeChannel(channel);
    };
  }, [enabled, orgId, runId, pollIntervalMs, fetchEvents]);

  const totals = useMemo(() => summarizeEventTelemetry(events), [events]);

  return { events, orgId, mode, error, totals, refresh: () => fetchEvents(lastIdRef.current) };
}
