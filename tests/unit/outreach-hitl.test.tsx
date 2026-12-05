import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { OutreachHitlWorkspace } from '@/components/features/outreach';
import { recordOutreachReplyGraphEdge, recordOutreachSentGraphEdge, type CypherWriteRunner } from '@/lib/graph/writers';
import { computeOutreachBodyHash } from '@/lib/outreach';

describe('P12/12b-12d Outreach HITL UI, bodyHash, and graph edge helpers', () => {
  it('computes deterministic SHA-256 bodyHash and detects edits', () => {
    const h1 = computeOutreachBodyHash('Subject A', 'Hello world');
    const h2 = computeOutreachBodyHash('Subject A', 'Hello world');
    const h3 = computeOutreachBodyHash('Subject A', 'Hello world edited');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);
  });

  it('writes CONTACTED_VIA and REPLIED_TO graph edges with bound orgId', async () => {
    const runner = vi.fn<CypherWriteRunner>(async () => undefined);
    await recordOutreachSentGraphEdge(
      {
        orgId: 'org-1',
        personId: 'person-1',
        productId: 'prod-1',
        channel: 'email',
        sentAt: '2026-12-05T12:00:00.000Z',
        messageId: 'msg-1',
      },
      runner,
    );
    expect(runner).toHaveBeenCalledTimes(1);
    expect(runner.mock.calls[0]?.[0]).toContain('CONTACTED_VIA');

    await recordOutreachReplyGraphEdge(
      {
        orgId: 'org-1',
        personId: 'person-1',
        productId: 'prod-1',
        repliedAt: '2026-12-05T13:00:00.000Z',
        sentiment: 'positive',
      },
      runner,
    );
    expect(runner).toHaveBeenCalledTimes(2);
    expect(runner.mock.calls[1]?.[0]).toContain('REPLIED_TO');
  });

  it('renders OutreachHitlWorkspace split-view with signals, risk flags, and 3 HITL buttons', () => {
    const html = renderToStaticMarkup(
      <OutreachHitlWorkspace
        candidateLeads={[{ leadId: 'lead-1', companyName: 'Acme Cloud' }]}
        initialMessages={[
          {
            id: 'msg-1',
            leadId: 'lead-1',
            companyName: 'Acme Cloud',
            personName: 'Priya Nair',
            personTitle: 'CFO',
            linkedinUrl: 'https://www.linkedin.com/in/priyanair',
            stepIndex: 1,
            channel: 'email',
            variantId: 'sig_intro_v1:email:vp_audit',
            subject: 'Series B audit automation',
            body: 'Congrats on the $28M Series B funding. Worth a quick chat?',
            status: 'needs_review',
            riskFlags: ['Reviewer: verify $28M figure'],
            signals: [
              {
                id: 'sig-1',
                type: 'funding',
                title: 'Series B Funding',
                quote: 'Acme Cloud raised $28M Series B.',
                sourceUrl: 'https://acme.example/news',
              },
            ],
            isDemo: false,
          },
        ]}
      />,
    );

    expect(html).toContain('Acme Cloud');
    expect(html).toContain('Priya Nair');
    expect(html).toContain('sig_intro_v1:email:vp_audit');
    expect(html).toContain('Cited Signals');
    expect(html).toContain('https://acme.example/news');
    expect(html).toContain('Risk Flags');
    expect(html).toContain('Approve');
    expect(html).toContain('Edit &amp; Approve');
    expect(html).toContain('Reject');
  });
});
