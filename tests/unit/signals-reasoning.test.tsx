import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GraphInsightsPanel } from '@/components/features/signals';
import {
  evaluateDisplacementOpportunities,
  evaluateJobReqSignals,
} from '@/lib/signals';

describe('P10/10c graph reasoning & GraphInsightsPanel', () => {
  it('evaluateJobReqSignals classifies likely_evaluating vs possible and enforces 45-day cutoff', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    const recent = new Date('2026-12-01T12:00:00.000Z');
    const stale = new Date('2026-10-01T12:00:00.000Z'); // > 45 days ago

    const res = evaluateJobReqSignals({
      now,
      keywords: ['vp', 'revops'],
      companies: [
        { id: 'c1', name: 'TwoJobs Corp' },
        { id: 'c2', name: 'OneJobPlusFunding Corp' },
        { id: 'c3', name: 'OneJobOnly Corp' },
        { id: 'c4', name: 'StaleJob Corp' },
      ],
      signals: [
        { companyId: 'c1', type: 'job_posting', title: 'VP Sales', sourceUrl: 'https://a.example/1', detectedAt: recent },
        { companyId: 'c1', type: 'job_posting', title: 'Head of RevOps', sourceUrl: 'https://a.example/2', detectedAt: recent },
        { companyId: 'c2', type: 'job_posting', title: 'VP Finance', sourceUrl: 'https://b.example/1', detectedAt: recent },
        { companyId: 'c2', type: 'funding', title: 'Series B', sourceUrl: 'https://b.example/2', detectedAt: recent },
        { companyId: 'c3', type: 'job_posting', title: 'RevOps Lead', sourceUrl: 'https://c.example/1', detectedAt: recent },
        { companyId: 'c4', type: 'job_posting', title: 'VP Engineering', sourceUrl: 'https://d.example/1', detectedAt: stale },
      ],
    });

    expect(res.find((r) => r.companyId === 'c1')?.stage).toBe('likely_evaluating');
    expect(res.find((r) => r.companyId === 'c2')?.stage).toBe('likely_evaluating');
    expect(res.find((r) => r.companyId === 'c3')?.stage).toBe('possible');
    expect(res.find((r) => r.companyId === 'c4')).toBeUndefined();
  });

  it('evaluateDisplacementOpportunities matches USES + displacement signals and excludes USES-only', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    const res = evaluateDisplacementOpportunities({
      companies: [
        { id: 'c1', name: 'ActiveDisp Co' },
        { id: 'c2', name: 'UsesOnly Co' },
      ],
      usesEdges: [
        { companyId: 'c1', competitorName: 'LegacyCRM', sourceUrl: 'https://c1.example/stack' },
        { companyId: 'c2', competitorName: 'LegacyCRM', sourceUrl: 'https://c2.example/stack' },
      ],
      signals: [
        { companyId: 'c1', type: 'renewal_window', title: 'Q4 renewal', sourceUrl: 'https://c1.example/news', detectedAt: now },
      ],
    });

    expect(res).toHaveLength(1);
    expect(res[0]?.companyId).toBe('c1');
    expect(res[0]?.competitor).toBe('LegacyCRM');
  });

  it('renders GraphInsightsPanel with likely wording and evidence links', () => {
    const html = renderToStaticMarkup(
      <GraphInsightsPanel
        jobReqEvaluations={[
          {
            companyId: 'c1',
            company: 'Acme Cloud',
            relevantJobs: 2,
            evidence: [{ title: 'VP RevOps', url: 'https://acme.example/careers' }],
            corroborating: ['funding'],
            stage: 'likely_evaluating',
          },
        ]}
        displacementOpportunities={[
          {
            companyId: 'c2',
            company: 'Beta Ops',
            competitor: 'LegacyCRM',
            usesSource: 'https://beta.example/stack',
            signals: [{ type: 'renewal_window', title: 'Q4 renewal', url: 'https://beta.example/news', detectedAt: '2026-12-05T12:00:00.000Z' }],
          },
        ]}
      />,
    );

    expect(html).toContain('Likely Buyer Evaluation Cycles');
    expect(html).toContain('Likely evaluating');
    expect(html).toContain('Competitor Displacement Opportunities');
    expect(html).toContain('Likely displacement opportunity');
    expect(html).toContain('https://acme.example/careers');
    expect(html).toContain('https://beta.example/news');
  });
});
