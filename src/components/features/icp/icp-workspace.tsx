'use client';

import { useState } from 'react';
import { Badge, NavyPill, Surface } from '@/components/glass';
import { AppShell } from '@/components/shell/app-shell';
import type { ExpansionKind, ExpansionSegmentRecord } from '@/lib/icp/expansions';
import { OFFICIAL_NAICS_CODES } from '@/lib/icp/naics';
import type { IcpFields, IcpVersionRecord } from '@/lib/icp/schema';
import { OFFICIAL_SIC_CODES } from '@/lib/icp/sic';
import { ICP_GENERATION_MIN_COMPLETENESS } from '@/lib/intake/schema';
import { ExpansionSegmentsCard } from './expansion-segments-card';
import { IcpFieldCard } from './icp-field-card';

export interface IcpWorkspaceProps {
  initialVersions: IcpVersionRecord[];
  initialExpansions?: ExpansionSegmentRecord[];
  completeness: number;
}

export function IcpWorkspace({
  initialVersions,
  initialExpansions = [],
  completeness,
}: IcpWorkspaceProps) {
  const [versions, setVersions] = useState<IcpVersionRecord[]>(initialVersions);
  const [expansions, setExpansions] = useState<ExpansionSegmentRecord[]>(initialExpansions);
  const [selectedId, setSelectedId] = useState<string>(initialVersions[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [naicsCode, setNaicsCode] = useState(OFFICIAL_NAICS_CODES[0]?.code ?? '513210');
  const [sicCode, setSicCode] = useState(OFFICIAL_SIC_CODES[0]?.code ?? '7372');

  const selected = versions.find((v) => v.id === selectedId) ?? versions[0] ?? null;
  const canGenerate = completeness >= ICP_GENERATION_MIN_COMPLETENESS;

  const handleGenerate = async () => {
    if (!canGenerate || busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/icp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: IcpVersionRecord;
        error?: { code: string; message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setErrorMessage(
          json.error ? `${json.error.code}: ${json.error.message}` : 'Failed to generate ICP',
        );
        return;
      }
      setVersions((prev) => [json.data!, ...prev]);
      setSelectedId(json.data.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Network error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFields = async (fields: IcpFields, editedPaths: string[]) => {
    if (!selected || busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/icp/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ fields, editedPaths }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: IcpVersionRecord;
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setErrorMessage(json.error?.message ?? 'Failed to save ICP version');
        return;
      }
      setVersions((prev) => [json.data!, ...prev]);
      setSelectedId(json.data.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Network error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell
      title="ICP & Expansion"
      contextLabel={selected ? `v${selected.version} · ${selected.status}` : 'No ICP yet'}
    >
      <div className="space-y-4">
        <Surface variant="card" className="flex flex-wrap items-center justify-between gap-3 p-[var(--s-4)]">
          <div className="flex items-center gap-3">
            <label className="text-[13px] font-medium text-[var(--ink-900)]">Version</label>
            <select
              value={selected?.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              disabled={versions.length === 0}
              className="glass-input px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            >
              {versions.length === 0 ? (
                <option value="">No versions yet</option>
              ) : (
                versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version} ({v.status})
                  </option>
                ))
              )}
            </select>
            <Badge tone={canGenerate ? 'ok' : 'warn'}>
              Intake {Math.round(completeness * 100)}%
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            {!canGenerate ? (
              <span className="type-sublabel text-[var(--warn)]">
                Complete at least 70% of intake fields first
              </span>
            ) : null}
            <NavyPill type="button" disabled={!canGenerate || busy} onClick={handleGenerate}>
              {busy ? 'Working...' : 'Generate ICP'}
            </NavyPill>
            {selected ? (
              <NavyPill
                type="button"
                disabled={busy || selected.status === 'approved'}
                onClick={async () => {
                  setBusy(true);
                  setErrorMessage(null);
                  try {
                    const res = await fetch(`/api/icp/${selected.id}/approve`, {
                      method: 'POST',
                      credentials: 'include',
                    });
                    const json = (await res.json()) as {
                      ok: boolean;
                      data?: IcpVersionRecord;
                      error?: { message: string };
                    };
                    if (!res.ok || !json.ok || !json.data) {
                      setErrorMessage(json.error?.message ?? 'Failed to approve ICP');
                      return;
                    }
                    setVersions((prev) =>
                      prev.map((v) =>
                        v.id === json.data!.id
                          ? json.data!
                          : v.status === 'approved'
                            ? { ...v, status: 'archived' }
                            : v,
                      ),
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {selected.status === 'approved' ? 'Approved ✓' : 'Approve ICP'}
              </NavyPill>
            ) : null}
          </div>
        </Surface>

        {errorMessage ? (
          <Surface variant="card" className="p-[var(--s-3)] text-[13px] text-[var(--warn)]">
            {errorMessage}
          </Surface>
        ) : null}

        {!selected ? (
          <Surface variant="card" className="p-[var(--s-5)] text-center">
            <p className="text-[14px] text-[var(--ink-900)]">
              No ICP versions generated yet. Complete Product Intake and click Generate ICP.
            </p>
          </Surface>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <IcpFieldCard
              title="Target Industries (NAICS / SIC)"
              items={selected.fields.industries.map((ind) => ({
                summary: (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{ind.value.name}</span>
                    <Badge tone="info">NAICS {ind.value.naics_code}</Badge>
                    <Badge tone="info">SIC {ind.value.sic_code}</Badge>
                  </div>
                ),
                confidence: ind.confidence,
                rationale: ind.rationale,
                evidence: ind.evidence,
              }))}
              onRemove={(idx) =>
                void handleSaveFields(
                  {
                    ...selected.fields,
                    industries: selected.fields.industries.filter((_, i) => i !== idx),
                  },
                  ['industries'],
                )
              }
              addForm={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={naicsCode}
                    onChange={(e) => setNaicsCode(e.target.value)}
                    className="glass-input px-2 py-1 text-[12px]"
                  >
                    {OFFICIAL_NAICS_CODES.map((n) => (
                      <option key={n.code} value={n.code}>
                        {n.code} — {n.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={sicCode}
                    onChange={(e) => setSicCode(e.target.value)}
                    className="glass-input px-2 py-1 text-[12px]"
                  >
                    {OFFICIAL_SIC_CODES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.title}
                      </option>
                    ))}
                  </select>
                  <NavyPill
                    type="button"
                    onClick={() => {
                      const naics = OFFICIAL_NAICS_CODES.find((n) => n.code === naicsCode);
                      void handleSaveFields(
                        {
                          ...selected.fields,
                          industries: [
                            ...selected.fields.industries,
                            {
                              value: {
                                name: naics?.title ?? naicsCode,
                                naics_code: naicsCode,
                                sic_code: sicCode,
                              },
                              confidence: 0,
                              rationale: 'Added manually by user',
                              evidence: [],
                            },
                          ],
                        },
                        ['industries'],
                      );
                    }}
                  >
                    Save
                  </NavyPill>
                </div>
              }
            />

            <IcpFieldCard
              title="Headcount Tiers"
              items={selected.fields.headcount_tiers.map((t) => ({
                summary: (
                  <span>
                    {t.value.label} ({t.value.min_employees}–{t.value.max_employees ?? '+'} employees)
                  </span>
                ),
                confidence: t.confidence,
                rationale: t.rationale,
                evidence: t.evidence,
              }))}
            />

            <IcpFieldCard
              title="Revenue Bands"
              items={selected.fields.revenue_bands.map((r) => ({
                summary: <span>{r.value.label}</span>,
                confidence: r.confidence,
                rationale: r.rationale,
                evidence: r.evidence,
              }))}
            />

            <IcpFieldCard
              title="Buyer Personas"
              items={selected.fields.personas.map((p) => ({
                summary: (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{p.value.role_label}</span>
                    <Badge tone="info">{p.value.seniority}</Badge>
                    <span className="type-sublabel">{p.value.titles.join(', ')}</span>
                  </div>
                ),
                confidence: p.confidence,
                rationale: p.rationale,
                evidence: p.evidence,
              }))}
            />

            <IcpFieldCard
              title="Trigger Events"
              items={selected.fields.trigger_events.map((ev) => ({
                summary: (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="info">{ev.value.type}</Badge>
                    <span>{ev.value.description}</span>
                    <span className="tnum type-sublabel">w={ev.value.weight}</span>
                  </div>
                ),
                confidence: ev.confidence,
                rationale: ev.rationale,
                evidence: ev.evidence,
              }))}
            />

            <IcpFieldCard
              title="Geography"
              items={selected.fields.geography.map((g) => ({
                summary: (
                  <span>
                    {g.value.region} ({g.value.countries.join(', ')})
                  </span>
                ),
                confidence: g.confidence,
                rationale: g.rationale,
                evidence: g.evidence,
              }))}
            />
          </div>
        )}

        <ExpansionSegmentsCard
          icpVersionId={selected?.id ?? null}
          expansions={expansions}
          busy={busy}
          onGenerate={async () => {
            if (!selected) return;
            setBusy(true);
            setErrorMessage(null);
            try {
              const res = await fetch('/api/icp/expansions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ icpVersionId: selected.id }),
              });
              const json = (await res.json()) as {
                ok: boolean;
                data?: ExpansionSegmentRecord[];
                error?: { code: string; message: string };
              };
              if (!res.ok || !json.ok || !json.data) {
                setErrorMessage(
                  json.error
                    ? `${json.error.code}: ${json.error.message}`
                    : 'Failed to generate expansions',
                );
                return;
              }
              setExpansions(json.data);
            } finally {
              setBusy(false);
            }
          }}
          onDecide={async (expansionId, action, patch) => {
            setBusy(true);
            setErrorMessage(null);
            try {
              const res = await fetch(`/api/icp/expansions/${expansionId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ action, patch }),
              });
              const json = (await res.json()) as {
                ok: boolean;
                data?: ExpansionSegmentRecord;
                error?: { message: string };
              };
              if (!res.ok || !json.ok || !json.data) {
                setErrorMessage(json.error?.message ?? 'Failed to update expansion');
                return;
              }
              setExpansions((prev) =>
                prev.map((e) => (e.id === json.data!.id ? json.data! : e)),
              );
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
    </AppShell>
  );
}
