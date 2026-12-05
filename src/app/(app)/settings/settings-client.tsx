'use client';

import { useState } from 'react';
import { FounderProfileForm } from '@/components/features/settings/founder-profile-form';
import { Badge, NavyPill, Surface } from '@/components/glass';
import { AppShell } from '@/components/shell/app-shell';
import type { FounderProfileRecord } from '@/lib/graph/founder-profile';

export interface SettingsClientProps {
  llmConfigured: boolean;
  supabaseConfigured: boolean;
  dispatchMode: string;
  initialFounderProfile?: FounderProfileRecord;
}

interface TestRunState {
  status: 'idle' | 'running' | 'ok' | 'error';
  message: string | null;
  runId: string | null;
}

export function SettingsClient({
  llmConfigured,
  supabaseConfigured,
  dispatchMode,
  initialFounderProfile,
}: SettingsClientProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [runState, setRunState] = useState<TestRunState>({
    status: 'idle',
    message: null,
    runId: null,
  });

  async function handleTestRun() {
    setRunState({ status: 'running', message: null, runId: null });
    try {
      const res = await fetch('/api/settings/test-run', {
        method: 'POST',
        credentials: 'include',
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { runId: string; result: { status: string; check: string } };
        error?: { code: string; message: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        setRunState({
          status: 'error',
          message: json.error
            ? `${json.error.code}: ${json.error.message}`
            : 'Test run failed',
          runId: null,
        });
        setDrawerOpen(true);
        return;
      }

      setRunState({
        status: 'ok',
        message: `Test run completed (${json.data.result.status})`,
        runId: json.data.runId,
      });
      setDrawerOpen(true);
    } catch (err) {
      setRunState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Network error',
        runId: null,
      });
    }
  }

  return (
    <AppShell
      title="Settings"
      contextLabel="Workspace & Developer"
      runId={runState.runId}
      agentDrawerOpen={drawerOpen}
      onAgentDrawerOpenChange={setDrawerOpen}
    >
      <div className="grid grid-cols-1 gap-[var(--panel-gap)] lg:grid-cols-2">
        <Surface variant="card" className="p-[var(--s-5)]">
          <h2 className="type-card-title">Workspace &amp; Integrations</h2>
          <p className="mt-1 type-sublabel">
            Runtime configuration status for this workspace.
          </p>
          <div className="mt-[var(--s-4)] space-y-3">
            <div className="glass-tile flex items-center justify-between px-[var(--s-3)] py-[var(--s-2)]">
              <span className="text-[14px] text-[var(--ink-900)]">Dispatch Mode</span>
              <Badge tone="info">{dispatchMode}</Badge>
            </div>
            <div className="glass-tile flex items-center justify-between px-[var(--s-3)] py-[var(--s-2)]">
              <span className="text-[14px] text-[var(--ink-900)]">LLM Provider</span>
              <Badge tone={llmConfigured ? 'ok' : 'warn'}>
                {llmConfigured ? 'Configured' : 'NOT_CONFIGURED'}
              </Badge>
            </div>
            <div className="glass-tile flex items-center justify-between px-[var(--s-3)] py-[var(--s-2)]">
              <span className="text-[14px] text-[var(--ink-900)]">Supabase Auth &amp; Realtime</span>
              <Badge tone={supabaseConfigured ? 'ok' : 'warn'}>
                {supabaseConfigured ? 'Configured' : 'NOT_CONFIGURED'}
              </Badge>
            </div>
          </div>
        </Surface>

        <Surface variant="card" className="p-[var(--s-5)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="type-card-title">Developer</h2>
              <p className="mt-1 type-sublabel">
                Execute a live LLM check and stream events into Agent Thinking.
              </p>
            </div>
            <NavyPill
              type="button"
              onClick={handleTestRun}
              disabled={runState.status === 'running'}
            >
              {runState.status === 'running' ? 'Running...' : 'Test run'}
            </NavyPill>
          </div>

          {runState.message ? (
            <div className="glass-tile mt-[var(--s-4)] flex items-center justify-between gap-3 px-[var(--s-3)] py-[var(--s-2)]">
              <span className="text-[13px] text-[var(--ink-900)]">{runState.message}</span>
              <Badge tone={runState.status === 'ok' ? 'ok' : 'warn'}>
                {runState.status === 'ok' ? 'OK' : 'NOT_CONFIGURED'}
              </Badge>
            </div>
          ) : null}
        </Surface>

        {initialFounderProfile ? (
          <FounderProfileForm initialProfile={initialFounderProfile} />
        ) : null}
      </div>
    </AppShell>
  );
}
