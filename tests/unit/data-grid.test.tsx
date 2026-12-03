import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CitationChip,
  DataGrid,
  EnrichmentCell,
  ScoreBar,
  TierPill,
  clampScore,
  type EnrichmentStatus,
} from '@/components/data';
import { ErrorState } from '@/components/glass';

interface RowItem {
  id: string;
  company: string;
  score: number;
}

const COLUMNS: LegacyColumnDef<RowItem, unknown>[] = [
  { accessorKey: 'company', header: 'Account' },
  {
    accessorKey: 'score',
    header: 'Score',
    meta: { align: 'right' },
    cell: ({ row }) => <ScoreBar score={row.original.score} />,
  },
];

describe('DataGrid and dense cell components', () => {
  it('renders dense 40px rows, sticky header, and loading/empty/error states', () => {
    const html = renderToStaticMarkup(
      <DataGrid data={[{ id: '1', company: 'Northstar (.example)', score: 88 }]} columns={COLUMNS} />,
    );
    expect(html).toContain('dense-grid-row');
    expect(html).toContain('sticky top-0');
    expect(html).toContain('Northstar (.example)');

    const loadingHtml = renderToStaticMarkup(<DataGrid data={[]} columns={COLUMNS} loading />);
    expect(loadingHtml).toContain('aria-busy="true"');

    const emptyHtml = renderToStaticMarkup(
      <DataGrid data={[]} columns={COLUMNS} emptyMessage="Nothing here yet." />,
    );
    expect(emptyHtml).toContain('Nothing here yet.');

    const errorHtml = renderToStaticMarkup(
      <DataGrid data={[]} columns={COLUMNS} error="Failed to load leads." onRetry={() => undefined} />,
    );
    expect(errorHtml).toContain('Failed to load leads.');
    expect(errorHtml).toContain('Retry');
  });

  it('engages virtualization above 200 rows without rendering all 250 DOM rows', () => {
    const manyRows: RowItem[] = Array.from({ length: 250 }, (_, idx) => ({
      id: String(idx),
      company: `Company ${idx} (.example)`,
      score: idx % 100,
    }));
    const html = renderToStaticMarkup(<DataGrid data={manyRows} columns={COLUMNS} />);
    expect(html).toContain('max-h-[480px]');
    expect(html).not.toContain('Company 249 (.example)');
  });

  it('renders EnrichmentCell for all 6 statuses and 2-decimal confidence', () => {
    const statuses: EnrichmentStatus[] = [
      'verified',
      'unverified',
      'risky',
      'not_found',
      'not_configured',
      'error',
    ];
    for (const status of statuses) {
      const html = renderToStaticMarkup(<EnrichmentCell status={status} confidence={0.92} />);
      expect(html).toContain('0.92');
    }
    const notConfiguredHtml = renderToStaticMarkup(<EnrichmentCell status="not_configured" />);
    expect(notConfiguredHtml).toContain('not configured');
  });

  it('renders CitationChip button and keeps unverified state honest (negative test)', () => {
    const verifiedHtml = renderToStaticMarkup(
      <CitationChip
        index={1}
        quote="Verified quote"
        url="https://northstar.example"
        fetchedAt="2026-12-03"
        verified
      />,
    );
    const unverifiedHtml = renderToStaticMarkup(
      <CitationChip
        index={2}
        quote="Unverified quote"
        url="https://cedar.example"
        fetchedAt="2026-12-03"
        verified={false}
      />,
    );

    expect(verifiedHtml).toContain('[1]');
    expect(unverifiedHtml).toContain('[2]');
    expect(unverifiedHtml).not.toContain('verified ✓');
  });

  it('renders TierPill and clamps ScoreBar without NaN (negative test)', () => {
    expect(renderToStaticMarkup(<TierPill tier="A" />)).toContain('>A<');
    expect(renderToStaticMarkup(<TierPill tier="B" />)).toContain('>B<');
    expect(renderToStaticMarkup(<TierPill tier="C" />)).toContain('>C<');
    expect(renderToStaticMarkup(<TierPill tier={null} />)).toContain('—');

    expect(clampScore(-10)).toBe(0);
    expect(clampScore(150)).toBe(100);
    expect(clampScore(Number.NaN)).toBeNull();
    expect(renderToStaticMarkup(<ScoreBar score={150} />)).toContain('>100<');
    expect(renderToStaticMarkup(<ScoreBar score={Number.NaN} />)).not.toContain('NaN');
  });

  it('renders ErrorState with Retry button and no stack trace (negative test)', () => {
    const html = renderToStaticMarkup(
      <ErrorState message="Unable to load preview." onRetry={() => undefined} />,
    );
    expect(html).toContain('Unable to load preview.');
    expect(html).toContain('Retry');
    expect(html).not.toContain('at Object.');
  });
});
