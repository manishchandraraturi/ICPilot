'use client';

import { useMemo, useState } from 'react';
import { SampleBadge, SampleDataToggle } from '@/components/data';
import { Badge, NavyPill, Surface } from '@/components/glass';
import { PageHeader } from '@/components/shell';
import type { CompetitorDetailItem, CompetitorLandscapeSummary } from '@/lib/competitors/query';
import type { CompetitorKind } from '@/lib/competitors/types';
import { CompetitorComparisonPanel } from './competitor-comparison-panel';

export interface CompetitorsWorkspaceProps {
  initialCompetitors: CompetitorDetailItem[];
  initialSummary: CompetitorLandscapeSummary;
}

const LANES: ReadonlyArray<{ kind: CompetitorKind; label: string }> = [
  { kind: 'direct', label: 'Direct' },
  { kind: 'indirect', label: 'Indirect' },
  { kind: 'alternative', label: 'Alternative' },
];

export function CompetitorsWorkspace({
  initialCompetitors,
  initialSummary,
}: CompetitorsWorkspaceProps) {
  const [competitors, setCompetitors] = useState<CompetitorDetailItem[]>(initialCompetitors);
  const [summary, setSummary] = useState<CompetitorLandscapeSummary>(initialSummary);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialCompetitors[0]?.id ?? null);
  const [scanning, setScanning] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function refreshCompetitors(nextDemo: boolean) {
    const res = await fetch(`/api/competitors?includeDemo=${String(nextDemo)}`);
    if (!res.ok) return;
    const json = (await res.json()) as {
      ok?: boolean;
      data?: { competitors: CompetitorDetailItem[]; summary: CompetitorLandscapeSummary };
    };
    if (json.data) {
      setCompetitors(json.data.competitors);
      setSummary(json.data.summary);
      setSelectedId((prev) =>
        json.data!.competitors.some((c) => c.id === prev)
          ? prev
          : (json.data!.competitors[0]?.id ?? null),
      );
    }
  }

  async function handleRunScan() {
    setScanning(true);
    setErrorText(null);
    setStatusText('Starting competitor scan...');
    try {
      const res = await fetch('/api/competitors/run', { method: 'POST' });
      const json = (await res.json()) as {
        data?: { jobId: string; done: boolean };
        error?: { message?: string };
      };
      if (!res.ok || !json.data?.jobId) {
        setErrorText(json.error?.message ?? 'Failed to start competitor scan');
        setScanning(false);
        return;
      }

      let done = json.data.done;
      let steps = 0;
      while (!done && steps < 20) {
        steps += 1;
        setStatusText(`Analyzing competitors (step ${steps})...`);
        const stepRes = await fetch(`/api/jobs/${json.data.jobId}/step`, { method: 'POST' });
        const stepJson = (await stepRes.json()) as { done?: boolean; error?: { message?: string } };
        if (!stepRes.ok) {
          setErrorText(stepJson.error?.message ?? 'Competitor scan step failed');
          setScanning(false);
          return;
        }
        done = Boolean(stepJson.done);
      }

      await refreshCompetitors(includeDemo);
      setStatusText('Competitor scan complete.');
    } catch {
      setErrorText('Network error while scanning competitors');
    } finally {
      setScanning(false);
    }
  }

  const visibleCompetitors = useMemo(
    () => competitors.filter((c) => includeDemo || !c.isDemo),
    [competitors, includeDemo],
  );

  const selectedCompetitor = useMemo(
    () => visibleCompetitors.find((c) => c.id === selectedId) ?? visibleCompetitors[0] ?? null,
    [visibleCompetitors, selectedId],
  );

  return (
    <div className="space-y-[var(--s-4)]">
      <div className="flex items-center justify-between gap-[var(--s-3)]">
        <PageHeader
          title="Competitors"
          contextLabel={includeDemo ? 'SAMPLE DATA' : undefined}
        />
        <NavyPill type="button" onClick={() => void handleRunScan()} disabled={scanning}>
          {scanning ? 'Scanning...' : 'Run Competitor Scan'}
        </NavyPill>
      </div>

      <Surface className="flex flex-wrap items-center justify-between gap-[var(--s-3)] p-[var(--s-3)]">
        <div className="flex flex-wrap items-center gap-[var(--s-2)] text-[12px]">
          <Badge>Total {summary.totalCompetitors}</Badge>
          <Badge>Direct {summary.byCategory.direct}</Badge>
          <Badge>Indirect {summary.byCategory.indirect}</Badge>
          <Badge>Alternative {summary.byCategory.alternative}</Badge>
          <Badge>Public Pricing {summary.publicPricingCount}</Badge>
        </div>

        <SampleDataToggle
          checked={includeDemo}
          onChange={(next: boolean) => {
            setIncludeDemo(next);
            void refreshCompetitors(next);
          }}
        />
      </Surface>

      {statusText ? <p className="text-[12px] text-[var(--ink-700)]">{statusText}</p> : null}
      {errorText ? <p className="text-[12px] text-[var(--danger)]">{errorText}</p> : null}

      {visibleCompetitors.length === 0 ? (
        <Surface className="space-y-[var(--s-3)] p-[var(--s-6)] text-center">
          <h2 className="text-[16px] font-medium text-[var(--ink-900)]">No competitors mapped yet</h2>
          <p className="text-[13px] text-[var(--ink-600)]">
            Run a competitor scan to discover direct, indirect, and alternative solutions with verified citations.
          </p>
          <div className="pt-1">
            <NavyPill type="button" onClick={() => void handleRunScan()} disabled={scanning}>
              Run Competitor Scan
            </NavyPill>
          </div>
        </Surface>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {LANES.map((lane) => {
              const laneItems = visibleCompetitors.filter((c) => c.category === lane.kind);
              return (
                <Surface key={lane.kind} className="space-y-[var(--s-3)] p-[var(--s-4)]">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[14px] font-medium text-[var(--ink-900)]">{lane.label}</h2>
                    <Badge>{laneItems.length}</Badge>
                  </div>

                  {laneItems.length === 0 ? (
                    <p className="text-[12px] text-[var(--ink-600)]">None discovered in this lane.</p>
                  ) : (
                    <div className="space-y-[var(--s-2)]">
                      {laneItems.map((comp) => {
                        const isSelected = selectedCompetitor?.id === comp.id;
                        return (
                          <button
                            key={comp.id}
                            type="button"
                            onClick={() => setSelectedId(comp.id)}
                            className={`w-full rounded-[var(--r-md)] border p-[var(--s-3)] text-left transition ${
                              isSelected
                                ? 'border-[var(--ink-900)] bg-[var(--surface-solid)]'
                                : 'border-[var(--border)] hover:border-[var(--ink-600)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[var(--ink-900)]">{comp.name}</span>
                              <SampleBadge isDemo={comp.isDemo} />
                            </div>
                            {comp.domain ? (
                              <p className="text-[11px] text-[var(--ink-600)]">{comp.domain}</p>
                            ) : null}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <Badge>
                                {comp.pricing.isPublic
                                  ? comp.pricing.priceText
                                  : 'Pricing not public'}
                              </Badge>
                              <Badge>{comp.claims.length} claims</Badge>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </Surface>
              );
            })}
          </div>

          <CompetitorComparisonPanel competitor={selectedCompetitor} />
        </>
      )}
    </div>
  );
}
