'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, NavyPill, Surface } from '@/components/glass';
import { DEFAULT_DISCOVERY_BUDGET } from '@/lib/discovery/schema';

export interface ApprovedIcpOption {
  id: string;
  version: number;
  productName: string;
}

export interface DiscoveryRunDialogProps {
  open: boolean;
  approvedIcps: ApprovedIcpOption[];
  onClose: () => void;
  onCompleted: () => void;
}

export function DiscoveryRunDialog({
  open,
  approvedIcps,
  onClose,
  onCompleted,
}: DiscoveryRunDialogProps) {
  const [icpVersionId, setIcpVersionId] = useState(approvedIcps[0]?.id ?? '');
  const [maxQueries, setMaxQueries] = useState<number>(DEFAULT_DISCOVERY_BUDGET.maxQueries);
  const [maxPages, setMaxPages] = useState<number>(DEFAULT_DISCOVERY_BUDGET.maxPages);
  const [maxCandidates, setMaxCandidates] = useState<number>(DEFAULT_DISCOVERY_BUDGET.maxCandidates);
  const [running, setRunning] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  if (!open) return null;

  async function handleStart() {
    if (!icpVersionId) return;
    setRunning(true);
    setErrorText(null);
    setStatusText('Planning discovery queries...');

    try {
      const res = await fetch('/api/discovery/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          icpVersionId,
          budget: { maxQueries, maxPages, maxCandidates },
        }),
      });
      const json = (await res.json()) as {
        jobId?: string;
        done?: boolean;
        progress?: number;
        total?: number | null;
        error?: { message?: string };
      };

      if (!res.ok || !json.jobId) {
        setErrorText(json.error?.message ?? 'Failed to start discovery run');
        setRunning(false);
        return;
      }

      let done = Boolean(json.done);
      let steps = 0;
      while (!done && steps < 25) {
        steps += 1;
        setStatusText(`Running discovery step ${steps}...`);
        const stepRes = await fetch(`/api/jobs/${json.jobId}/step`, { method: 'POST' });
        const stepJson = (await stepRes.json()) as {
          done?: boolean;
          progress?: number;
          total?: number | null;
          error?: { message?: string };
        };
        if (!stepRes.ok) {
          setErrorText(stepJson.error?.message ?? 'Discovery step failed');
          setRunning(false);
          return;
        }
        done = Boolean(stepJson.done);
      }

      setStatusText('Discovery complete.');
      setRunning(false);
      onCompleted();
      onClose();
    } catch {
      setErrorText('Network error while running discovery');
      setRunning(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Run Discovery"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink-900)]/30 p-[var(--s-4)] backdrop-blur-sm"
    >
      <Surface variant="solid" className="w-full max-w-[460px] space-y-[var(--s-4)] p-[var(--s-5)]">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-medium text-[var(--ink-900)]">Run Discovery</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            className="text-[12px] text-[var(--ink-600)] hover:text-[var(--ink-900)]"
          >
            Close
          </button>
        </div>

        {approvedIcps.length === 0 ? (
          <div className="space-y-[var(--s-3)] rounded-[var(--r-md)] border border-[var(--border)] p-[var(--s-3)]">
            <Badge>No approved ICP</Badge>
            <p className="text-[13px] text-[var(--ink-700)]">
              Approve an ICP version before running buyer discovery.
            </p>
            <Link
              href="/icp"
              className="inline-block text-[12px] font-medium text-[var(--ink-900)] underline"
            >
              Go to ICP Engine
            </Link>
          </div>
        ) : (
          <div className="space-y-[var(--s-3)]">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--ink-600)]">
                Approved ICP Version
              </span>
              <select
                value={icpVersionId}
                onChange={(e) => setIcpVersionId(e.target.value)}
                disabled={running}
                className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2 text-[13px] text-[var(--ink-900)]"
              >
                {approvedIcps.map((icp) => (
                  <option key={icp.id} value={icp.id}>
                    {icp.productName} — ICP v{icp.version}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-3 gap-[var(--s-2)]">
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--ink-600)]">Max Queries</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxQueries}
                  onChange={(e) => setMaxQueries(Number(e.target.value) || 1)}
                  disabled={running}
                  className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-[13px] text-[var(--ink-900)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--ink-600)]">Max Pages</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={maxPages}
                  onChange={(e) => setMaxPages(Number(e.target.value) || 1)}
                  disabled={running}
                  className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-[13px] text-[var(--ink-900)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--ink-600)]">Max Leads</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={maxCandidates}
                  onChange={(e) => setMaxCandidates(Number(e.target.value) || 1)}
                  disabled={running}
                  className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-[13px] text-[var(--ink-900)]"
                />
              </label>
            </div>
          </div>
        )}

        {statusText ? <p className="text-[12px] text-[var(--ink-700)]">{statusText}</p> : null}
        {errorText ? <p className="text-[12px] text-[var(--danger)]">{errorText}</p> : null}

        <div className="flex justify-end gap-[var(--s-2)]">
          <NavyPill type="button" onClick={handleStart} disabled={running || approvedIcps.length === 0}>
            {running ? 'Running...' : 'Start Discovery'}
          </NavyPill>
        </div>
      </Surface>
    </div>
  );
}
