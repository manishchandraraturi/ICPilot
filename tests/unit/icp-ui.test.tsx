import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConfidenceRing, IcpWorkspace } from '@/components/features/icp';
import type { IcpVersionRecord } from '@/lib/icp/schema';

vi.mock('next/navigation', () => ({
  usePathname: () => '/icp',
  useRouter: () => ({ push: vi.fn() }),
}));

const SAMPLE_VERSION: IcpVersionRecord = {
  id: '00000000-0000-0000-0000-000000000001',
  orgId: '00000000-0000-0000-0000-000000000002',
  productId: '00000000-0000-0000-0000-000000000003',
  version: 1,
  status: 'draft',
  approvedAt: null,
  createdAt: '2026-12-04T00:00:00.000Z',
  fields: {
    industries: [
      {
        value: { name: 'Software Publishers', naics_code: '513210', sic_code: '7372' },
        confidence: 0.82,
        rationale: 'Targets SaaS teams',
        evidence: [{ kind: 'intake', ref: 'features', quote: 'ICP Engine' }],
      },
    ],
    headcount_tiers: [
      {
        value: { label: 'Mid-Market', min_employees: 50, max_employees: 500 },
        confidence: 0.75,
        rationale: 'Reference customer size',
        evidence: [],
      },
    ],
    revenue_bands: [
      {
        value: { label: '$5M-$50M ARR', min_arr_usd: 5_000_000, max_arr_usd: 50_000_000 },
        confidence: 0.3,
        rationale: 'Matches ACV',
        evidence: [],
      },
    ],
    personas: [
      {
        value: { role_label: 'VP Sales', titles: ['VP of Sales'], seniority: 'vp' },
        confidence: 0.85,
        rationale: 'Primary buyer',
        evidence: [],
      },
    ],
    trigger_events: [
      {
        value: { type: 'exec_hire', description: 'New VP Sales hired', weight: 0.85 },
        confidence: 0.7,
        rationale: 'High intent',
        evidence: [],
      },
    ],
    geography: [
      {
        value: { region: 'North America', countries: ['US', 'CA'] },
        confidence: 0.9,
        rationale: 'Stated in geography_notes',
        evidence: [],
      },
    ],
  },
};

describe('P5/5b ICP UI: ConfidenceRing & IcpWorkspace', () => {
  it('ConfidenceRing formats 2 decimals and clamps out-of-range/NaN values without NaN in SVG', () => {
    const okHtml = renderToStaticMarkup(<ConfidenceRing confidence={0.82} />);
    expect(okHtml).toContain('0.82');
    expect(okHtml).not.toContain('NaN');

    const clampedHigh = renderToStaticMarkup(<ConfidenceRing confidence={1.5} />);
    expect(clampedHigh).toContain('1.00');
    expect(clampedHigh).not.toContain('NaN');

    const clampedNan = renderToStaticMarkup(<ConfidenceRing confidence={Number.NaN} />);
    expect(clampedNan).toContain('0.00');
    expect(clampedNan).not.toContain('NaN');
  });

  it('IcpWorkspace renders all 6 ICP dimensions, NAICS/SIC badges, and disables Generate ICP below 0.70', () => {
    const html = renderToStaticMarkup(
      <IcpWorkspace initialVersions={[SAMPLE_VERSION]} completeness={0.5} />,
    );
    expect(html).toContain('Target Industries (NAICS / SIC)');
    expect(html).toContain('NAICS 513210');
    expect(html).toContain('SIC 7372');
    expect(html).toContain('Headcount Tiers');
    expect(html).toContain('Revenue Bands');
    expect(html).toContain('Buyer Personas');
    expect(html).toContain('Trigger Events');
    expect(html).toContain('Geography');
    expect(html).toContain('0.82');
    expect(html).toContain('Complete at least 70% of intake fields first');
  });
});
