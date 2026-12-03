'use client';

import { DndContext } from '@dnd-kit/core';
import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import { useState } from 'react';
import {
  CitationChip,
  DataGrid,
  EnrichmentCell,
  SampleBadge,
  SampleDataToggle,
  ScoreBar,
  TierPill,
  type EnrichmentStatus,
  type TierValue,
} from '@/components/data';
import {
  BandChart,
  BarsCard,
  DropZone,
  EmptyState,
  ErrorState,
  FilterChips,
  FolderCard,
  GaugeCard,
  GlassSkeleton,
  HeroMetric,
  PlusTile,
  type FilterGroup,
} from '@/components/glass';
import { AppShell, type DockView } from '@/components/shell';

interface PreviewRow {
  id: string;
  company: string;
  contact: string;
  emailStatus: EnrichmentStatus;
  confidence: number | null;
  tier: TierValue;
  score: number;
  citationUrl: string;
  citationQuote: string;
  verified: boolean;
}

const FILTER_GROUPS: FilterGroup[] = [
  {
    id: 'industry',
    label: 'Industry',
    options: [
      { value: 'b2b-saas', label: 'B2B SaaS' },
      { value: 'fintech', label: 'FinTech' },
    ],
  },
  {
    id: 'channel',
    label: 'Channel',
    options: [
      { value: 'email', label: 'Email' },
      { value: 'linkedin', label: 'LinkedIn' },
    ],
  },
  {
    id: 'tier',
    label: 'Tier',
    options: [
      { value: 'A', label: 'Tier A' },
      { value: 'B', label: 'Tier B' },
      { value: 'C', label: 'Tier C' },
    ],
  },
  {
    id: 'status',
    label: 'Status',
    options: [
      { value: 'matched', label: 'Matched' },
      { value: 'contacted', label: 'Contacted' },
    ],
  },
];

const PREVIEW_ROWS: PreviewRow[] = [
  {
    id: '1',
    company: 'Northstar Labs (.example)',
    contact: 'VP Engineering',
    emailStatus: 'verified',
    confidence: 0.94,
    tier: 'A',
    score: 88,
    citationUrl: 'https://northstar.example/careers',
    citationQuote: 'Hiring Head of Platform Infrastructure to scale telemetry.',
    verified: true,
  },
  {
    id: '2',
    company: 'Harbor Cloud (.example)',
    contact: 'Director of RevOps',
    emailStatus: 'unverified',
    confidence: 0.62,
    tier: 'B',
    score: 68,
    citationUrl: 'https://harbor.example/press',
    citationQuote: 'Announced Series B expansion into European enterprise accounts.',
    verified: true,
  },
  {
    id: '3',
    company: 'Cedar Systems (.example)',
    contact: 'Head of Security',
    emailStatus: 'not_configured',
    confidence: null,
    tier: 'C',
    score: 44,
    citationUrl: 'https://cedar.example/about',
    citationQuote: 'Draft citation pending verification.',
    verified: false,
  },
  {
    id: '4',
    company: 'Loomis Data (.example)',
    contact: 'CTO',
    emailStatus: 'error',
    confidence: null,
    tier: 'B',
    score: 59,
    citationUrl: 'https://loomis.example/blog',
    citationQuote: 'Migrating analytics pipeline to real-time event streaming.',
    verified: true,
  },
];

const COLUMNS: LegacyColumnDef<PreviewRow, unknown>[] = [
  {
    accessorKey: 'company',
    header: 'Account',
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <span>{row.original.company}</span>
        <SampleBadge isDemo />
      </div>
    ),
  },
  { accessorKey: 'contact', header: 'Role' },
  {
    id: 'enrichment',
    header: 'Enrichment',
    cell: ({ row }) => (
      <EnrichmentCell status={row.original.emailStatus} confidence={row.original.confidence} />
    ),
  },
  {
    id: 'citation',
    header: 'Source',
    cell: ({ row, table }) => (
      <CitationChip
        index={table.getRowModel().rows.findIndex((r) => r.id === row.id) + 1}
        quote={row.original.citationQuote}
        url={row.original.citationUrl}
        fetchedAt="2026-12-03"
        verified={row.original.verified}
      />
    ),
  },
  {
    accessorKey: 'tier',
    header: 'Tier',
    cell: ({ row }) => <TierPill tier={row.original.tier} />,
  },
  {
    accessorKey: 'score',
    header: 'Score',
    meta: { align: 'right' },
    cell: ({ row }) => <ScoreBar score={row.original.score} />,
  },
];

/** Interactive kitchen-sink preview of the P1 glass design system. */
export function DesignPreviewClient() {
  const [dockView, setDockView] = useState<DockView>('cards');
  const [selectedFilters, setSelectedFilters] = useState<Record<string, string[]>>({
    tier: ['A'],
  });
  const [includeSample, setIncludeSample] = useState(true);
  const [retryCount, setRetryCount] = useState(0);

  return (
    <AppShell
      title="Component Preview"
      contextLabel="SAMPLE DATA"
      counts={{ pendingSuggestions: 2, newLeads: 15, pendingApprovals: 3 }}
      dockView={dockView}
      onDockChange={setDockView}
    >
      <DndContext id="preview-dnd">
        <div className="space-y-[var(--s-6)]">
          <section aria-label="Pinned views" className="flex flex-wrap items-center gap-[var(--s-4)]">
            <PlusTile onClick={() => setDockView('cards')} />
            <FolderCard
              title="Pipeline Overview"
              subtitle="In Last 7 days"
              glow="purple"
              previewMetrics={[
                { label: 'Matched', value: '2,589', bars: [45, 70, 60, 90] },
                { label: 'Active', value: '482', bars: [35, 55, 75, 85] },
              ]}
            />
            <FolderCard
              title="Conversion Rate"
              subtitle="In Last 7 days"
              glow="red"
              previewMetrics={[
                { label: 'Reply', value: '37.6%', bars: [30, 80, 50, 95] },
                { label: 'Booked', value: '12.4%', bars: [25, 45, 65, 70] },
              ]}
            />
            <DropZone id="preview-drop-zone" />
          </section>

          <section className="grid grid-cols-1 gap-[var(--s-4)] xl:grid-cols-12">
            <div className="xl:col-span-5">
              <HeroMetric
                title="Pipeline Engagement"
                subtitle="In Last 7 days"
                metricLabel="Leads matched: Day"
                metricValue="40,439.00"
                subStats={[
                  { label: 'Avg. time to reply', value: '3m 42s' },
                  { label: 'Reply rate', value: '37.6%' },
                  { label: 'Touches per lead', value: '5.2' },
                  { label: 'Re-engaged', value: '18,320' },
                ]}
              />
            </div>

            <div className="space-y-[var(--s-4)] xl:col-span-7">
              <FilterChips
                groups={FILTER_GROUPS}
                selected={selectedFilters}
                onChange={(groupId, values) =>
                  setSelectedFilters((prev) => ({ ...prev, [groupId]: values }))
                }
              />
              <BandChart
                title="Outreach Velocity"
                subtitle="In Last 7 days"
                upperLabel="Leads contacted"
                lowerLabel="Leads replied"
                points={[
                  { label: '17 Sep', upper: 12400, lower: 5800 },
                  { label: '18 Sep', upper: 13900, lower: 7100 },
                  { label: '19 Sep', upper: 13200, lower: 6600 },
                  { label: '20 Sep', upper: 15800, lower: 8400 },
                  { label: '21 Sep', upper: 17100, lower: 9200 },
                  { label: '22 Sep', upper: 16400, lower: 8900 },
                  { label: '23 Sep', upper: 18200, lower: 9600 },
                ]}
                callout={{ metric: '+24%', caption: 'Leads contacted vs 7 days ago' }}
              />
            </div>
          </section>

          <section className="grid grid-cols-1 gap-[var(--s-4)] xl:grid-cols-12">
            <div className="xl:col-span-5">
              <GaugeCard
                title="Credit Balance Used"
                subtitle="In Last 7 days"
                value={72}
                max={100}
                displayValue="40,439"
                deltaLabel="+7.9%"
              />
            </div>
            <div className="xl:col-span-7">
              <BarsCard
                title="Outreach Sent"
                subtitle="Per day"
                items={[
                  { label: 'Mon', value: 110000 },
                  { label: 'Tue', value: 135000 },
                  { label: 'Wed', value: 92000 },
                  { label: 'Thu', value: 148000 },
                  { label: 'Fri', value: 125000 },
                  { label: 'Sat', value: 84000 },
                  { label: 'Sun', value: 139000 },
                ]}
                callout={{ metric: '+0.8%', caption: 'Outreach sent per 1 min' }}
              />
            </div>
          </section>

          <section aria-label="Dense data grid" className="space-y-[var(--s-3)]">
            <div className="flex items-center justify-end">
              <SampleDataToggle
                checked={includeSample}
                onChange={setIncludeSample}
                demoCount={PREVIEW_ROWS.length}
              />
            </div>
            <DataGrid data={includeSample ? PREVIEW_ROWS : []} columns={COLUMNS} />
          </section>

          <section aria-label="Interaction states" className="grid grid-cols-1 gap-[var(--s-4)] md:grid-cols-3">
            <GlassSkeleton variant="metric" />
            <EmptyState
              message="No leads match the selected preview filters."
              actionLabel="Reset filters"
              onAction={() => setSelectedFilters({})}
            />
            <ErrorState
              message={`Sample connection error (retried ${retryCount}x).`}
              onRetry={() => setRetryCount((c) => c + 1)}
            />
          </section>
        </div>
      </DndContext>
    </AppShell>
  );
}
