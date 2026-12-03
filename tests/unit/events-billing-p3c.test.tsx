import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AgentDrawer } from '@/components/shell/agent-drawer';
import { CREDIT_COSTS } from '@/lib/billing';
import { toHttpStatus } from '@/lib/errors';
import {
  mergeAgentEvents,
  summarizeEventTelemetry,
} from '@/lib/events/use-agent-events';
import type { AgentEventRecord } from '@/lib/events';

describe('P3/3c unit tests: events, AgentDrawer, billing', () => {
  it('mergeAgentEvents deduplicates by id and sorts chronologically', () => {
    const e1: AgentEventRecord = {
      id: 2,
      orgId: 'org-1',
      runId: 'run-1',
      ts: '2026-12-03T10:00:02.000Z',
      type: 'graph',
      message: 'Traversed 4 nodes',
      data: { cypher: 'MATCH (n) RETURN n' },
    };
    const e2: AgentEventRecord = {
      id: 1,
      orgId: 'org-1',
      runId: 'run-1',
      ts: '2026-12-03T10:00:01.000Z',
      type: 'reason',
      message: 'Started run',
      data: { tokensIn: 100, tokensOut: 50, costUsd: 0.0001 },
    };
    const merged = mergeAgentEvents([e1], [e2, e1]);
    expect(merged.map((e) => e.id)).toEqual([1, 2]);
  });

  it('summarizeEventTelemetry sums tokens and USD cost', () => {
    const events: AgentEventRecord[] = [
      {
        id: 1,
        orgId: 'org-1',
        runId: null,
        ts: '2026-12-03T10:00:01.000Z',
        type: 'reason',
        message: 'call 1',
        data: { tokensIn: 100, tokensOut: 40, costUsd: 0.0001 },
      },
      {
        id: 2,
        orgId: 'org-1',
        runId: null,
        ts: '2026-12-03T10:00:02.000Z',
        type: 'reason',
        message: 'call 2',
        data: { tokensIn: 200, tokensOut: 60, costUsd: 0.00025 },
      },
    ];
    expect(summarizeEventTelemetry(events)).toEqual({
      tokens: 400,
      costUsd: 0.00035,
    });
  });

  it('CREDIT_COSTS and CREDITS_EXHAUSTED HTTP mapping match spec', () => {
    expect(CREDIT_COSTS).toEqual({ enrich: 5, send: 1, graph: 0.1 });
    expect(toHttpStatus('CREDITS_EXHAUSTED')).toBe(402);
  });

  it('AgentDrawer renders canonical event types, expandable details, and footer totals', () => {
    const html = renderToStaticMarkup(
      <AgentDrawer
        open
        onToggle={() => {}}
        isStreaming
        totalTokens={400}
        totalCostUsd={0.0004}
        events={[
          {
            id: '1',
            ts: '10:00:01',
            type: 'reason',
            message: 'Evaluating ICP',
            details: { model: 'gemini-2.5-flash' },
          },
          {
            id: '2',
            ts: '10:00:02',
            type: 'cite_ok',
            message: 'Verified source',
          },
          {
            id: '3',
            ts: '10:00:03',
            type: 'error',
            message: 'Provider timeout',
          },
        ]}
      />,
    );
    expect(html).toContain('Agent Thinking');
    expect(html).toContain('reason');
    expect(html).toContain('cite_ok');
    expect(html).toContain('error');
    expect(html).toContain('Details');
    expect(html).toContain('400');
  });
});
