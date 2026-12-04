import http from 'node:http';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpansionSegmentsCard } from '@/components/features/icp';
import { filterAcceptedExpansions, type ExpansionSegmentRecord } from '@/lib/icp/expansions';

let server: http.Server;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/v1/chat/completions') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '{}' } }] }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  vi.restoreAllMocks();
});

const SAMPLE_EXPANSIONS: ExpansionSegmentRecord[] = [
  {
    id: 'exp-1',
    orgId: 'org-1',
    icpVersionId: 'icp-1',
    segment: 'FinTech Compliance Teams',
    kind: 'adjacent',
    reasoning: 'Shared SOC2 & audit requirements',
    evidenceSourceIds: [],
    confidence: 0.78,
    status: 'accepted',
    adjustedValue: null,
    decidedBy: 'user-1',
    decidedAt: '2026-12-04T00:00:00.000Z',
  },
  {
    id: 'exp-2',
    orgId: 'org-1',
    icpVersionId: 'icp-1',
    segment: 'Healthcare SaaS',
    kind: 'emerging_vertical',
    reasoning: 'Growing outbound teams',
    evidenceSourceIds: [],
    confidence: 0.65,
    status: 'adjusted',
    adjustedValue: { segment: 'Digital Health SaaS' },
    decidedBy: 'user-1',
    decidedAt: '2026-12-04T00:00:00.000Z',
  },
  {
    id: 'exp-3',
    orgId: 'org-1',
    icpVersionId: 'icp-1',
    segment: 'Legacy Retail',
    kind: 'non_obvious',
    reasoning: 'Low fit',
    evidenceSourceIds: [],
    confidence: 0.25,
    status: 'dismissed',
    adjustedValue: null,
    decidedBy: 'user-1',
    decidedAt: '2026-12-04T00:00:00.000Z',
  },
  {
    id: 'exp-4',
    orgId: 'org-1',
    icpVersionId: 'icp-1',
    segment: 'Logistics Tech',
    kind: 'adjacent',
    reasoning: 'Pending review',
    evidenceSourceIds: [],
    confidence: 0.55,
    status: 'suggested',
    adjustedValue: null,
    decidedBy: null,
    decidedAt: null,
  },
];

describe('P5/5c ICP expansions unit tests', () => {
  it('filterAcceptedExpansions includes accepted/adjusted and excludes dismissed/suggested', () => {
    const accepted = filterAcceptedExpansions(SAMPLE_EXPANSIONS);
    expect(accepted.map((e) => e.id)).toEqual(['exp-1', 'exp-2']);
  });

  it('ExpansionSegmentsCard renders segments, confidence rings, and Accept/Adjust/Dismiss buttons', () => {
    const html = renderToStaticMarkup(
      <ExpansionSegmentsCard
        icpVersionId="icp-1"
        expansions={SAMPLE_EXPANSIONS}
        onGenerate={() => {}}
        onDecide={() => {}}
      />,
    );
    expect(html).toContain('Expansion Segments');
    expect(html).toContain('FinTech Compliance Teams');
    expect(html).toContain('0.78');
    expect(html).toContain('Accept');
    expect(html).toContain('Adjust');
    expect(html).toContain('Dismiss');
  });
});
