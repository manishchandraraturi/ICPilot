'use client';

import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  CitationChip,
  DataGrid,
  SampleBadge,
  SampleDataToggle,
  ScoreBar,
  TierPill,
} from '@/components/data';
import { Badge, NavyPill, Surface } from '@/components/glass';
import { PageHeader } from '@/components/shell';
import type { LeadListItem } from '@/lib/discovery/leads-query';
import { DiscoveryRunDialog, type ApprovedIcpOption } from './discovery-run-dialog';

export interface LeadsWorkspaceProps {
  initialLeads: LeadListItem[];
  approvedIcps: ApprovedIcpOption[];
}

export function LeadsWorkspace({ initialLeads, approvedIcps }: LeadsWorkspaceProps) {
  const [leads, setLeads] = useState<LeadListItem[]>(initialLeads);
  const [includeExcluded, setIncludeExcluded] = useState(false);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function refreshLeads(nextExcluded: boolean, nextDemo: boolean) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        includeExcluded: String(nextExcluded),
        includeDemo: String(nextDemo),
      });
      const res = await fetch(`/api/leads?${params.toString()}`);
      if (res.ok) {
        const json = (await res.json()) as { leads: LeadListItem[] };
        setLeads(json.leads ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  const visibleLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((item) => {
      if (!includeExcluded && item.excluded) return false;
      if (!includeDemo && item.isDemo) return false;
      if (!q) return true;
      return (
        item.companyName.toLowerCase().includes(q) ||
        (item.companyDomain ?? '').toLowerCase().includes(q) ||
        (item.person?.fullName ?? '').toLowerCase().includes(q) ||
        (item.person?.title ?? '').toLowerCase().includes(q)
      );
    });
  }, [leads, includeExcluded, includeDemo, search]);

  const excludedCount = useMemo(() => leads.filter((l) => l.excluded).length, [leads]);

  const columns: LegacyColumnDef<LeadListItem>[] = [
    {
      id: 'company',
      header: 'Account',
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex items-center gap-[var(--s-2)]">
            <Link
              href={`/leads/${item.id}`}
              className="font-medium text-[var(--ink-900)] hover:underline"
            >
              {item.companyName}
            </Link>
            {item.companyDomain ? (
              <span className="text-[11px] text-[var(--ink-600)]">{item.companyDomain}</span>
            ) : null}
            <SampleBadge isDemo={item.isDemo} />
            {item.excluded ? (
              <Badge>{item.exclusionReason ?? 'Excluded'}</Badge>
            ) : null}
          </div>
        );
      },
    },
    {
      id: 'buyer',
      header: 'Role-Matched Buyer',
      cell: ({ row }) => {
        const item = row.original;
        return item.person ? (
          <div className="truncate">
            <span className="font-medium text-[var(--ink-900)]">{item.person.fullName}</span>
            {item.person.title ? (
              <span className="ml-1.5 text-[11px] text-[var(--ink-600)]">{item.person.title}</span>
            ) : null}
          </div>
        ) : (
          <span className="text-[12px] text-[var(--ink-600)]">Not identified</span>
        );
      },
    },
    {
      id: 'citations',
      header: 'Citations',
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1">
          {row.original.citations.slice(0, 2).map((c, idx) => (
            <CitationChip
              key={c.id}
              index={idx + 1}
              quote={c.quote}
              url={c.url}
              fetchedAt={c.verifiedAt ?? ''}
              verified={c.verified}
            />
          ))}
        </div>
      ),
    },
    {
      id: 'score',
      header: 'Tier & Score',
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex items-center gap-[var(--s-2)]">
            <TierPill tier={item.tier === 'A' || item.tier === 'B' || item.tier === 'C' ? item.tier : 'C'} />
            <ScoreBar score={item.compositeScore ?? 0} />
          </div>
        );
      },
    },
    {
      id: 'stage',
      header: 'Stage',
      cell: ({ row }) => <Badge>{row.original.stage}</Badge>,
    },
  ];

  return (
    <div className="space-y-[var(--s-4)]">
      <div className="flex items-center justify-between gap-[var(--s-3)]">
        <PageHeader
          title="Leads"
          contextLabel={includeDemo ? 'SAMPLE DATA' : undefined}
        />
        <NavyPill type="button" onClick={() => setDialogOpen(true)}>
          Run Discovery
        </NavyPill>
      </div>

      <Surface className="flex flex-wrap items-center justify-between gap-[var(--s-3)] p-[var(--s-3)]">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search company, domain, or buyer..."
          aria-label="Search leads"
          className="min-w-[240px] flex-1 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
        />

        <div className="flex flex-wrap items-center gap-[var(--s-3)]">
          <button
            type="button"
            role="switch"
            aria-checked={includeExcluded}
            onClick={() => {
              const next = !includeExcluded;
              setIncludeExcluded(next);
              void refreshLeads(next, includeDemo);
            }}
            className="rounded-[var(--r-pill)] border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--ink-900)]"
          >
            Show Excluded ({excludedCount})
          </button>

          <SampleDataToggle
            checked={includeDemo}
            onChange={(next: boolean) => {
              setIncludeDemo(next);
              void refreshLeads(includeExcluded, next);
            }}
          />
        </div>
      </Surface>

      {visibleLeads.length === 0 ? (
        <Surface className="space-y-[var(--s-3)] p-[var(--s-6)] text-center">
          <h2 className="text-[16px] font-medium text-[var(--ink-900)]">No verified leads yet</h2>
          <p className="text-[13px] text-[var(--ink-600)]">
            Run discovery against your approved ICP to find cited accounts and role-matched buyers.
          </p>
          <div className="pt-1">
            <NavyPill type="button" onClick={() => setDialogOpen(true)}>
              Run Discovery
            </NavyPill>
          </div>
        </Surface>
      ) : (
        <DataGrid
          data={visibleLeads}
          columns={columns}
          loading={loading}
        />
      )}

      <DiscoveryRunDialog
        open={dialogOpen}
        approvedIcps={approvedIcps}
        onClose={() => setDialogOpen(false)}
        onCompleted={() => void refreshLeads(includeExcluded, includeDemo)}
      />
    </div>
  );
}
