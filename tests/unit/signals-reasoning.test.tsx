import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GraphReasoningCards } from '@/components/features/signals';

describe('P10/10c GraphReasoningCards', () => {
  it('renders job-req evaluations and displacement opportunities with likely wording and evidence links', () => {
    const html = renderToStaticMarkup(
      <GraphReasoningCards
        jobReqEvaluations={[
          {
            companyId: 'c1',
            companyName: 'Acme Cloud',
            signalId: 's1',
            signalTitle: 'Hiring VP of Revenue Operations',
            quote: 'Hiring VP of RevOps',
            sourceUrl: 'https://acme.example/careers',
            reasoning: 'Acme Cloud is likely evaluating solutions based on hiring signal: "Hiring VP of Revenue Operations".',
            detectedAt: '2026-12-05T12:00:00.000Z',
          },
        ]}
        displacementOpportunities={[
          {
            companyId: 'c2',
            companyName: 'Beta Ops',
            competitorName: 'LegacyCRM',
            signalId: 's2',
            signalType: 'renewal_window',
            signalTitle: 'Q4 renewal window',
            quote: 'Evaluating replacements for LegacyCRM',
            sourceUrl: 'https://beta.example/news',
            reasoning: 'Beta Ops shows a likely displacement opportunity away from LegacyCRM (renewal window).',
            detectedAt: '2026-12-05T12:00:00.000Z',
          },
        ]}
      />,
    );

    expect(html).toContain('Likely Evaluating (Job Requisitions)');
    expect(html).toContain('likely evaluating');
    expect(html).toContain('Likely Displacement Opportunities');
    expect(html).toContain('LegacyCRM');
    expect(html).toContain('View evidence');
    expect(html).toContain('https://acme.example/careers');
    expect(html).toContain('https://beta.example/news');
  });

  it('renders honest empty states when no signals exist', () => {
    const html = renderToStaticMarkup(
      <GraphReasoningCards jobReqEvaluations={[]} displacementOpportunities={[]} />,
    );
    expect(html).toContain('No job requisition evaluation signals detected yet.');
    expect(html).toContain('No renewal or churn displacement signals detected yet.');
  });
});
