import { describe, expect, it } from 'vitest';
import {
  buildCompetitorLandscapeSummary,
  verifyComparisonPoints,
  type CompetitorDetailItem,
} from '@/lib/competitors';

describe('P8/8b competitor differentiation & battlecard summary (COM-04)', () => {
  const sourcesByUrl = new Map([
    [
      'https://rivalcrm.example/features',
      {
        id: 'src-1',
        url: 'https://rivalcrm.example/features',
        text: 'RivalCRM Inc is a sales intelligence suite focused on bulk email blasts without citation verification.',
        fetchedAt: '2026-12-05T00:00:00.000Z',
      },
    ],
  ]);

  const intakeCorpusText = 'SignalFlow AI. Deterministic quote verification. Neo4j warm-path graph.';

  it('verifies competitor points against fetched source and differentiators against intake://product', () => {
    const adv = verifyComparisonPoints({
      points: [
        {
          point: 'Supports bulk email blasts',
          category: 'workflow',
          quote: 'RivalCRM Inc is a sales intelligence suite focused on bulk email blasts without citation verification.',
          source_url: 'https://rivalcrm.example/features',
        },
      ],
      sourcesByUrl,
      allowIntakeCitation: false,
    });
    expect(adv.verified).toHaveLength(1);
    expect(adv.verified[0]?.verified).toBe(true);
    expect(adv.verified[0]?.sourceId).toBe('src-1');

    const diff = verifyComparisonPoints({
      points: [
        {
          point: 'Deterministic quote verification',
          category: 'trust_citations',
          quote: 'Deterministic quote verification.',
          source_url: 'intake://product',
        },
      ],
      sourcesByUrl,
      intakeCorpusText,
      allowIntakeCitation: true,
    });
    expect(diff.verified).toHaveLength(1);
    expect(diff.verified[0]?.url).toBe('intake://product');
    expect(diff.verified[0]?.verified).toBe(true);
  });

  it('NEGATIVE: rejects fabricated quotes and disallows intake://product on advantages_vs_us', () => {
    const res = verifyComparisonPoints({
      points: [
        {
          point: 'Fabricated claim',
          category: 'other',
          quote: 'RivalCRM has 99.99% uptime SLA and SOC2 Type II.',
          source_url: 'https://rivalcrm.example/features',
        },
        {
          point: 'Disallowed intake citation',
          category: 'architecture',
          quote: 'Deterministic quote verification.',
          source_url: 'intake://product',
        },
      ],
      sourcesByUrl,
      intakeCorpusText,
      allowIntakeCitation: false,
    });

    expect(res.verified).toHaveLength(0);
    expect(res.rejected).toHaveLength(2);
  });

  it('builds CompetitorLandscapeSummary across categories and pricing visibility', () => {
    const items: CompetitorDetailItem[] = [
      {
        id: 'c1',
        productId: 'p1',
        name: 'RivalCRM',
        domain: 'rivalcrm.example',
        category: 'direct',
        positioning: 'Bulk outreach',
        valueProps: [],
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
        pricing: { isPublic: false, tierName: null, priceText: 'Pricing not public', packaging: null },
      },
      {
        id: 'c2',
        productId: 'p1',
        name: 'SheetOps',
        domain: 'sheetops.example',
        category: 'alternative',
        positioning: 'Spreadsheets',
        valueProps: [],
        advantagesVsUs: [],
        differentiatorsOurs: [],
        isDemo: false,
        claims: [],
        pricing: { isPublic: true, tierName: 'Pro', priceText: '$99/mo', packaging: 'Monthly' },
      },
    ];

    const summary = buildCompetitorLandscapeSummary(items);
    expect(summary.totalCompetitors).toBe(2);
    expect(summary.byCategory).toEqual({ direct: 1, indirect: 0, alternative: 1 });
    expect(summary.publicPricingCount).toBe(1);
    expect(summary.nonPublicPricingCount).toBe(1);
    expect(summary.topDifferentiators).toHaveLength(1);
    expect(summary.topDifferentiators[0]?.competitorName).toBe('RivalCRM');
  });
});
