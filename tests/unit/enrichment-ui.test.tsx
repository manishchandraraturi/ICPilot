import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { EnrichmentCell, EnrichmentWorkspace } from '@/components/features/enrichment';
import { POST as runEnrichmentPost } from '@/app/api/enrichment/run/route';

describe('P11/11d Enrichment UI & /api/enrichment/run', () => {
  it('renders EnrichmentCell with status, confidence, and MX badge', () => {
    const html = renderToStaticMarkup(
      <EnrichmentCell
        value="priya@acme.example"
        status="verified"
        confidence={0.94}
        mxValid={true}
      />,
    );
    expect(html).toContain('priya@acme.example');
    expect(html).toContain('verified');
    expect(html).toContain('94%');
    expect(html).toContain('MX ok');
  });

  it('renders EnrichmentWorkspace with 4 provider cards and Enrich Selected', () => {
    const html = renderToStaticMarkup(
      <EnrichmentWorkspace
        providerStatuses={{
          hunter: 'configured',
          apollo: 'not_configured',
          clearbit: 'not_configured',
          prospeo: 'not_configured',
        }}
        leads={[
          {
            leadId: 'lead-1',
            companyName: 'Acme Corp',
            personName: 'Priya Nair',
            email: 'priya@acme.example',
            emailStatus: 'verified',
            confidence: 0.94,
            mxValid: true,
          },
        ]}
      />,
    );
    expect(html).toContain('hunter');
    expect(html).toContain('apollo');
    expect(html).toContain('clearbit');
    expect(html).toContain('prospeo');
    expect(html).toContain('Enrich Selected (0)');
    expect(html).toContain('Acme Corp');
  });

  it('rejects /api/enrichment/run when unauthenticated or invalid body', async () => {
    const res = await runEnrichmentPost(
      new Request('http://localhost/api/enrichment/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: [] }),
      }),
    );
    expect(res.ok).toBe(false);
  });
});
