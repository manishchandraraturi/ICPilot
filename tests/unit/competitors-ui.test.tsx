import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CompetitorsWorkspace } from '@/components/features/competitors';
import {
  buildCompetitorLandscapeSummary,
  type CompetitorDetailItem,
} from '@/lib/competitors/query';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const sampleCompetitors: CompetitorDetailItem[] = [
  {
    id: 'comp-1',
    productId: 'prod-1',
    name: 'PulseOps Inc',
    domain: 'pulseops.example',
    category: 'direct',
    positioning: 'Direct revenue intelligence platform.',
    valueProps: [
      {
        point: 'Automated pipeline forecasting',
        category: 'workflow',
        quote: 'PulseOps Inc offers automated pipeline forecasting.',
        url: 'https://pulseops.example/features',
        sourceId: 'src-1',
        verified: true,
      },
    ],
    advantagesVsUs: [],
    differentiatorsOurs: [
      {
        point: 'Deterministic quote verification',
        category: 'trust_citations',
        quote: 'Deterministic quote verification.',
        url: 'intake://product',
        sourceId: null,
        verified: true,
      },
    ],
    isDemo: false,
    claims: [],
    pricing: {
      isPublic: true,
      tierName: 'Growth',
      priceText: '$1,200/mo',
      packaging: 'Tiered SaaS',
    },
  },
  {
    id: 'comp-2',
    productId: 'prod-1',
    name: 'RevGrid AI',
    domain: 'revgrid.example',
    category: 'indirect',
    positioning: 'Adjacent CRM analytics.',
    valueProps: [],
    advantagesVsUs: [],
    differentiatorsOurs: [],
    isDemo: false,
    claims: [],
    pricing: {
      isPublic: false,
      tierName: null,
      priceText: 'Pricing not public',
      packaging: null,
    },
  },
  {
    id: 'comp-3',
    productId: 'prod-1',
    name: 'SheetOps',
    domain: 'sheetops.example',
    category: 'alternative',
    positioning: 'Manual spreadsheet workflow.',
    valueProps: [],
    advantagesVsUs: [],
    differentiatorsOurs: [],
    isDemo: false,
    claims: [],
    pricing: {
      isPublic: false,
      tierName: null,
      priceText: 'Pricing not public',
      packaging: null,
    },
  },
];

describe('P8/8c Competitors UI (COM-01..COM-04)', () => {
  it('renders three category lanes, Pricing not public, and cited comparison panel', () => {
    const summary = buildCompetitorLandscapeSummary(sampleCompetitors);
    const html = renderToStaticMarkup(
      <CompetitorsWorkspace initialCompetitors={sampleCompetitors} initialSummary={summary} />,
    );

    expect(html).toContain('Direct');
    expect(html).toContain('Indirect');
    expect(html).toContain('Alternative');
    expect(html).toContain('PulseOps Inc');
    expect(html).toContain('RevGrid AI');
    expect(html).toContain('SheetOps');
    expect(html).toContain('$1,200/mo');
    expect(html).toContain('Pricing not public');
    expect(html).toContain('Automated pipeline forecasting');
    expect(html).toContain('https://pulseops.example/features');
    expect(html).toContain('Product Intake');
  });

  it('renders honest empty state when no competitors exist', () => {
    const html = renderToStaticMarkup(
      <CompetitorsWorkspace
        initialCompetitors={[]}
        initialSummary={buildCompetitorLandscapeSummary([])}
      />,
    );
    expect(html).toContain('No competitors mapped yet');
    expect(html).toContain('Run Competitor Scan');
  });
});
