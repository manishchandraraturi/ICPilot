import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApolloProvider, createHunterProvider } from '@/lib/enrichment';

describe('P11/11a EnrichmentProvider: Hunter.io & Apollo adapters', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url?.startsWith('/email-finder')) {
        res.end(
          JSON.stringify({
            data: {
              email: 'jane@acme.example',
              score: 94,
              linkedin_url: 'https://linkedin.com/in/janedoe',
              position: 'VP Engineering',
            },
          }),
        );
        return;
      }
      if (req.url?.startsWith('/people/match')) {
        res.end(
          JSON.stringify({
            person: {
              email: 'jane@acme.example',
              email_status: 'verified',
              linkedin_url: 'https://linkedin.com/in/janedoe',
              title: 'VP Engineering',
              organization: {
                primary_domain: 'acme.example',
                city: 'San Francisco',
                country: 'US',
              },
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
    delete process.env.HUNTER_API_KEY;
    delete process.env.APOLLO_API_KEY;
  });

  it('returns not_configured when API keys are missing', async () => {
    delete process.env.HUNTER_API_KEY;
    delete process.env.APOLLO_API_KEY;

    const hunter = createHunterProvider(baseUrl);
    const apollo = createApolloProvider(baseUrl);
    expect(hunter.isConfigured()).toBe(false);
    expect(apollo.isConfigured()).toBe(false);

    const hRes = await hunter.enrich({ domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' });
    const aRes = await apollo.enrich({ domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' });

    expect(hRes.ok && hRes.value.status).toBe('not_configured');
    expect(aRes.ok && aRes.value.status).toBe('not_configured');
  });

  it('parses Hunter.io and Apollo responses when configured', async () => {
    process.env.HUNTER_API_KEY = 'hunter-test-key';
    process.env.APOLLO_API_KEY = 'apollo-test-key';

    const hunter = createHunterProvider(baseUrl);
    const apollo = createApolloProvider(baseUrl);

    const hRes = await hunter.enrich({ domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' });
    expect(hRes.ok).toBe(true);
    if (hRes.ok) {
      expect(hRes.value.status).toBe('verified');
      expect(hRes.value.email).toBe('jane@acme.example');
      expect(hRes.value.emailConfidence).toBe(94);
    }

    const aRes = await apollo.enrich({ domain: 'acme.example', firstName: 'Jane', lastName: 'Doe' });
    expect(aRes.ok).toBe(true);
    if (aRes.ok) {
      expect(aRes.value.status).toBe('verified');
      expect(aRes.value.email).toBe('jane@acme.example');
      expect(aRes.value.hqLocation).toBe('San Francisco, US');
    }
  });
});
