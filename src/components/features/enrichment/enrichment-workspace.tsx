'use client';

import { useState } from 'react';
import { Badge, NavyPill, Surface } from '@/components/glass';
import type { EnrichmentProviderName, EnrichmentStatus } from '@/lib/enrichment';
import { EnrichmentCell } from './enrichment-cell';

export interface EnrichmentLeadRow {
  leadId: string;
  companyName: string;
  personName: string | null;
  email: string | null;
  emailStatus: EnrichmentStatus;
  confidence: number | null;
  mxValid: boolean | null;
}

export interface EnrichmentWorkspaceProps {
  providerStatuses: Record<EnrichmentProviderName, 'configured' | 'not_configured'>;
  leads: EnrichmentLeadRow[];
}

export function EnrichmentWorkspace({ providerStatuses, leads }: EnrichmentWorkspaceProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function toggleLead(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleEnrichSelected() {
    if (selectedIds.size === 0) return;
    setRunning(true);
    setMessage(null);
    try {
      const res = await fetch('/api/enrichment/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: Array.from(selectedIds) }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage(json?.error?.message ?? 'Enrichment failed.');
        return;
      }
      setMessage(`Enriched ${json?.data?.enrichedCount ?? selectedIds.size} lead(s).`);
    } catch {
      setMessage('Network error while running enrichment.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(providerStatuses) as EnrichmentProviderName[]).map((name) => {
          const st = providerStatuses[name];
          return (
            <Surface key={name} className="p-4 flex items-center justify-between">
              <span className="text-sm font-medium capitalize text-[var(--text-primary)]">
                {name}
              </span>
              <Badge tone={st === 'configured' ? 'ok' : 'warn'}>{st}</Badge>
            </Surface>
          );
        })}
      </div>

      <Surface className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Lead Enrichment Queue
          </h2>
          <div className="flex items-center gap-3">
            {message ? <span className="text-xs text-[var(--text-secondary)]">{message}</span> : null}
            <NavyPill
              type="button"
              size="sm"
              onClick={handleEnrichSelected}
              disabled={running || selectedIds.size === 0}
            >
              {running ? 'Enriching…' : `Enrich Selected (${selectedIds.size})`}
            </NavyPill>
          </div>
        </div>

        {leads.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            No leads available for enrichment yet. Run discovery first.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <th className="py-2 pr-3">Select</th>
                  <th className="py-2 pr-3">Company</th>
                  <th className="py-2 pr-3">Contact</th>
                  <th className="py-2">Email &amp; MX</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((row) => (
                  <tr key={row.leadId} className="border-b border-[var(--border-subtle)]">
                    <td className="py-2 pr-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.companyName}`}
                        checked={selectedIds.has(row.leadId)}
                        onChange={() => toggleLead(row.leadId)}
                      />
                    </td>
                    <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">
                      {row.companyName}
                    </td>
                    <td className="py-2 pr-3 text-[var(--text-secondary)]">
                      {row.personName ?? '—'}
                    </td>
                    <td className="py-2">
                      <EnrichmentCell
                        value={row.email}
                        status={row.emailStatus}
                        confidence={row.confidence}
                        mxValid={row.mxValid}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Surface>
    </div>
  );
}
