import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApolloProvider, createHunterProvider } from '@/lib/enrichment';

describe('P11/11a Hunter.io & Apollo enrichment adapters', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url?.includes('secret-test-key')) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ errors: [{ details: 'Unauthorized' }] }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url?.startsWith('/v2/email-finder')) {
        const isAcceptAll = req.url.includes('first_name=Accept');
        res.end(
          JSON.stringify({
            data: {
              email: isAcceptAll ? 'accept@acme.example' : 'jane@acme.example',
              score: isAcceptAll ? 70 : 94,
              verification: { status: isAcceptAll ? 'accept_all' : 'valid' },
            },
          }),
        );
        return;
      }
      if (req.url?.startsWith('/v2/domain-search')) {
        res.end(
          JSON.stringify({
            data: {
              domain: 'acme.example',
              city: 'Austin',
              state: 'TX',
              country: 'US',
            },
          }),
        );
        return;
      }
      if (req.url?.startsWith('/api/v1/people/match')) {
        let body = '';
        req.on('data', (c) => {
          body += c;
        });
        req.on('end', () => {
          const guessed = body.includes('Guessed');
          res.end(
            JSON.stringify({
              person: {
                email: guessed ? 'guess@acme.example' : 'jane@acme.example',
                email_status: guessed ? 'guessed' : 'verified',
                linkedin_url: 'https://www.linkedin.com/in/janedoe',
              },
            }),
          );
        });
        return;
      }
      if (req.url?.startsWith('/api/v1/organizations/enrich')) {
        res.end(
          JSON.stringify({
            organization: {
              primary_domain: 'acme.example',
              city: 'San Francisco',
              state: 'CA',
              country: 'US',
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

  it('Hunter resolves valid email as verified, accept_all as risky, and domain-search HQ', async () => {
    const hunter = createHunterProvider({ apiKey: 'hunter-ok', baseUrl });
    const valid = await hunter.enrich(
      { domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' },
      'email',
    );
    expect(valid.status).toBe('verified');
    expect(valid.confidence).toBe(0.94);

    const risky = await hunter.enrich(
      { domain: 'acme.example', firstName: 'Accept', lastName: 'All' },
      'email',
    );
    expect(risky.status).toBe('risky');

    const hq = await hunter.enrich({ domain: 'acme.example' }, 'hq');
    expect(hq.status).toBe('verified');
    expect(hq.value).toBe('Austin, TX, US');
  });

  it('Apollo resolves verified email + LinkedIn, guessed as unverified, and org domain + HQ', async () => {
    const apollo = createApolloProvider({ apiKey: 'apollo-ok', baseUrl });
    const email = await apollo.enrich(
      { domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' },
      'email',
    );
    expect(email.status).toBe('verified');

    const li = await apollo.enrich(
      { domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' },
      'linkedin',
    );
    expect(li.status).toBe('verified');
    expect(li.value).toBe('https://www.linkedin.com/in/janedoe');

    const guessed = await apollo.enrich(
      { domain: 'acme.example', firstName: 'Guessed', lastName: 'User' },
      'email',
    );
    expect(guessed.status).toBe('unverified');

    const hq = await apollo.enrich({ domain: 'acme.example' }, 'hq');
    expect(hq.status).toBe('verified');
    expect(hq.value).toBe('San Francisco, CA, US');
  });

  it('returns not_configured when API keys are absent', async () => {
    const hunter = createHunterProvider({ apiKey: '', baseUrl });
    const apollo = createApolloProvider({ apiKey: '', baseUrl });
    expect(hunter.isConfigured()).toBe(false);
    expect(apollo.isConfigured()).toBe(false);

    const hRes = await hunter.enrich({ domain: 'acme.example', fullName: 'Jane Doe' }, 'email');
    const aRes = await apollo.enrich({ domain: 'acme.example', fullName: 'Jane Doe' }, 'email');
    expect(hRes.status).toBe('not_configured');
    expect(hRes.value).toBeNull();
    expect(aRes.status).toBe('not_configured');
    expect(aRes.value).toBeNull();
  });

  it('returns error status on HTTP 401 without leaking api_key', async () => {
    const hunter = createHunterProvider({ apiKey: 'secret-test-key', baseUrl });
    const res = await hunter.enrich(
      { domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' },
      'email',
    );
    expect(res.status).toBe('error');
    expect(res.errorMessage ?? '').not.toContain('secret-test-key');
  });
});
