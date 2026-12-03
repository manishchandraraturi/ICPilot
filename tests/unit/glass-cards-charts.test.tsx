import { DndContext } from '@dnd-kit/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BandChart,
  BarsCard,
  DropZone,
  FilterChips,
  FolderCard,
  GaugeCard,
  HeroMetric,
  PlusTile,
  computeBandChartGeometry,
  computeBarMetrics,
  computeGaugeArc,
} from '@/components/glass';

describe('BandChart geometry and SVG', () => {
  it('computes finite coordinates, closed polygon, and exact dot counts', () => {
    const geo = computeBandChartGeometry([
      { label: '17 Sep', upper: 120, lower: 80 },
      { label: '18 Sep', upper: 160, lower: 90 },
      { label: '19 Sep', upper: 140, lower: 70 },
    ]);

    expect(geo.upperPoints).toHaveLength(3);
    expect(geo.lowerPoints).toHaveLength(3);
    expect(geo.bandPolygonPoints.split(' ')).toHaveLength(6);
    for (const pt of [...geo.upperPoints, ...geo.lowerPoints]) {
      expect(Number.isFinite(pt.x)).toBe(true);
      expect(Number.isFinite(pt.y)).toBe(true);
    }
  });

  it('handles empty, zero, and inverted points without NaN (negative test)', () => {
    const emptyGeo = computeBandChartGeometry([]);
    expect(emptyGeo.bandPolygonPoints).toBe('');
    expect(emptyGeo.upperPoints).toHaveLength(0);

    const zeroInvertedGeo = computeBandChartGeometry([
      { label: 'D1', upper: 0, lower: 0 },
      { label: 'D2', upper: 5, lower: 20 },
    ]);
    expect(zeroInvertedGeo.bandPolygonPoints).not.toContain('NaN');

    const emptyHtml = renderToStaticMarkup(<BandChart title="Activity" points={[]} />);
    expect(emptyHtml).toContain('No chart data available.');
  });

  it('renders BandChart SVG with hatch pattern, dashed gridlines, dots, callout, and sr-only table', () => {
    const html = renderToStaticMarkup(
      <BandChart
        title="Outreach Band"
        points={[
          { label: '17 Sep', upper: 120, lower: 60 },
          { label: '18 Sep', upper: 150, lower: 80 },
        ]}
        callout={{ metric: '+24%', caption: 'Leads contacted vs 7 days ago' }}
      />,
    );

    expect(html).toContain('<pattern');
    expect(html).toContain('stroke-dasharray="6 8"');
    expect(html).toContain('var(--chart-dot-dark)');
    expect(html).toContain('var(--chart-dot-grey)');
    expect(html).toContain('+24%');
    expect(html).toContain('class="sr-only"');
  });
});

describe('GaugeCard and BarsCard', () => {
  it('renders GaugeCard SVG arc, displayValue, and delta badge', () => {
    const html = renderToStaticMarkup(
      <GaugeCard
        title="Credit Balance"
        value={75}
        max={100}
        displayValue="40,439"
        deltaLabel="+7.9%"
      />,
    );

    expect(html).toContain('var(--ink-200)');
    expect(html).toContain('var(--ink-900)');
    expect(html).toContain('40,439');
    expect(html).toContain('+7.9%');
  });

  it('clamps out-of-range and zero-max GaugeCard inputs safely (negative test)', () => {
    expect(computeGaugeArc(-50, 100).ratio).toBe(0);
    expect(computeGaugeArc(250, 100).ratio).toBe(1);
    const zeroMax = computeGaugeArc(10, 0);
    expect(zeroMax.ratio).toBe(1);
    expect(Number.isNaN(zeroMax.dashOffset)).toBe(false);
  });

  it('renders BarsCard with 6px bars, Y ticks, callout, and sr-only table (plus empty negative test)', () => {
    const emptyBars = computeBarMetrics([]);
    expect(emptyBars.bars).toHaveLength(0);
    const zeroBars = computeBarMetrics([{ label: 'Mon', value: 0 }]);
    expect(Number.isNaN(zeroBars.bars[0]?.height ?? NaN)).toBe(false);

    const html = renderToStaticMarkup(
      <BarsCard
        title="Outreach Volume"
        items={[
          { label: 'Mon', value: 120 },
          { label: 'Tue', value: 80 },
        ]}
        callout={{ metric: '+0.8%', caption: 'Outreach sent per 1 min' }}
      />,
    );

    expect(html).toContain('width="6"');
    expect(html).toContain('+0.8%');
    expect(html).toContain('class="sr-only"');
  });
});

describe('FolderCard, PlusTile, DropZone, HeroMetric, and FilterChips', () => {
  it('renders FolderCard with peeking sheets, title, subtitle, and glow token', () => {
    const html = renderToStaticMarkup(
      <FolderCard title="Pipeline Overview" subtitle="In Last 7 days" glow="purple" />,
    );

    expect(html).toContain('Pipeline Overview');
    expect(html).toContain('In Last 7 days');
    expect(html).toContain('var(--accent-purple-glow)');
  });

  it('renders PlusTile and DropZone inside DndContext', () => {
    const html = renderToStaticMarkup(
      <DndContext>
        <PlusTile />
        <DropZone id="saved-view-drop" />
      </DndContext>,
    );

    expect(html).toContain('aria-label="Create saved view"');
    expect(html).toContain('Drag a segment here (or any other component)');
  });

  it('renders HeroMetric with headline value and 2x2 sub-stats', () => {
    const html = renderToStaticMarkup(
      <HeroMetric
        title="Pipeline Engagement"
        subtitle="In Last 7 days"
        metricLabel="Leads matched: Day"
        metricValue="1,240"
        subStats={[
          { label: 'Avg. time to reply', value: '3m 42s' },
          { label: 'Reply rate', value: '37.6%' },
          { label: 'Touches per lead', value: '5.2' },
          { label: 'Re-engaged', value: '84' },
        ]}
      />,
    );

    expect(html).toContain('1,240');
    expect(html).toContain('3m 42s');
    expect(html).toContain('37.6%');
    expect(html).toContain('5.2');
    expect(html).toContain('84');
  });

  it('renders FilterChips with labels, chevrons, and active count badge', () => {
    const html = renderToStaticMarkup(
      <FilterChips
        groups={[
          { id: 'industry', label: 'Industry', options: [{ value: 'saas', label: 'SaaS' }] },
          { id: 'tier', label: 'Tier', options: [{ value: 'a', label: 'Tier A' }] },
        ]}
        selected={{ industry: ['saas'] }}
        onChange={() => undefined}
      />,
    );

    expect(html).toContain('Industry');
    expect(html).toContain('Tier');
    expect(html).toContain('>1<');
  });
});
