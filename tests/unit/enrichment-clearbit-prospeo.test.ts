import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createClearbitProvider,
  createProspeoProvider,
  getEnrichmentProviderStatuses,
} from '@/lib/enrichment';

describe('P11/11b Clearbit & Prospeo adapters + provider registry', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url?.startsWith('/v2/companies/find')) {
        res.end(
          JSON.stringify({
            domain: 'acme.example',
            geo: { city: 'New York', stateCode: 'NY', country: 'US' },
          }),
        );
        return;
      }
      if (req.url?.startsWith('/v2/people/find')) {
        res.end(
          JSON.stringify({
            email: 'jane@acme.example',
            linkedin: { handle: 'janedoe' },
          }),
        );
        return;
      }
      if (req.url?.startsWith('/email-finder')) {
        res.end(
          JSON.stringify({
            error: false,
            response: {
              email: 'jane@acme.example',
              email_status: 'VALID',
              linkedin_url: 'https://www.linkedin.com/in/janedoe',
            },
          }),
        );
        return;
      }
      res.end('{}');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('Clearbit resolves domain, HQ, and LinkedIn handle', async () => {
    const clearbit = createClearbitProvider({ apiKey: 'cb-ok', baseUrl });
    const dom = await clearbit.enrich({ domain: 'acme.example' }, 'domain');
    expect(dom.status).toBe('verified');
    expect(dom.value).toBe('acme.example');

    const hq = await clearbit.enrich({ domain: 'acme.example' }, 'hq');
    expect(hq.status).toBe('verified');
    expect(hq.value).toBe('New York, NY, US');

    const li = await clearbit.enrich({ domain: 'acme.example', fullName: 'Jane Doe' }, 'linkedin');
    expect(li.status).toBe('verified');
    expect(li.value).toBe('https://www.linkedin.com/in/janedoe');
  });

  it('Prospeo resolves VALID email as verified and LinkedIn URL', async () => {
    const prospeo = createProspeoProvider({ apiKey: 'pr-ok', baseUrl });
    const email = await prospeo.enrich(
      { domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' },
      'email',
    );
    expect(email.status).toBe('verified');
    expect(email.value).toBe('jane@acme.example');

    const li = await prospeo.enrich(
      { domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' },
      'linkedin',
    );
    expect(li.status).toBe('verified');
    expect(li.value).toBe('https://www.linkedin.com/in/janedoe');
  });

  it('returns not_configured when keys are absent and reports all 4 statuses', async () => {
    const cb = createClearbitProvider({ apiKey: '', baseUrl });
    const pr = createProspeoProvider({ apiKey: '', baseUrl });
    expect((await cb.enrich({ domain: 'acme.example' }, 'domain')).status).toBe('not_configured');
    expect((await pr.enrich({ domain: 'acme.example', fullName: 'Jane Doe' }, 'email')).status).toBe(
      'not_configured',
    );

    const statuses = getEnrichmentProviderStatuses();
    expect(Object.keys(statuses)).toEqual(['hunter', 'apollo', 'clearbit', 'prospeo']);
  });
});
