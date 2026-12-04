import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createSerperProvider, createTavilyProvider } from '@/lib/search';

let server: http.Server;
let baseUrl = '';
let tavilyMode: 'ok' | '401' | '503' = 'ok';
let tavilyRequests = 0;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/tavily/search') {
      tavilyRequests++;
      if (tavilyMode === '401') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'unauthorized' }));
        return;
      }
      if (tavilyMode === '503') {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'unavailable' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          results: [
            {
              url: 'https://acme.example/about',
              title: 'Acme About',
              content: 'B2B compliance software',
              published_date: '2026-11-01',
            },
            {
              url: 'javascript:alert(1)',
              title: 'Bad URL',
              content: 'Should be filtered out',
            },
          ],
        }),
      );
      return;
    }

    if (req.url === '/serper/search') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          organic: [
            {
              link: 'https://northstar.example/news',
              title: 'Northstar News',
              snippet: 'Series B announcement',
              date: '2026-10-15',
            },
          ],
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  tavilyMode = 'ok';
  tavilyRequests = 0;
  delete process.env.TAVILY_API_KEY;
  delete process.env.SERPER_API_KEY;
});

describe('P6/6a search providers: Tavily & Serper', () => {
  it('parses Tavily results and filters out non-http URLs', async () => {
    const tavily = createTavilyProvider({
      apiKey: 'tavily-test-key',
      baseUrl: `${baseUrl}/tavily`,
    });
    const res = await tavily.search('B2B compliance');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value).toHaveLength(1);
      expect(res.value[0]).toEqual({
        url: 'https://acme.example/about',
        title: 'Acme About',
        snippet: 'B2B compliance software',
        publishedAt: '2026-11-01',
      });
    }
  });

  it('parses Serper organic results', async () => {
    const serper = createSerperProvider({
      apiKey: 'serper-test-key',
      baseUrl: `${baseUrl}/serper`,
    });
    const res = await serper.search('Northstar Series B');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value).toHaveLength(1);
      expect(res.value[0]?.url).toBe('https://northstar.example/news');
    }
  });

  it('returns NOT_CONFIGURED when API keys are absent', async () => {
    const tavily = createTavilyProvider();
    const res = await tavily.search('test');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('NOT_CONFIGURED');
    }
  });

  it('fails immediately on 401 without retrying', async () => {
    tavilyMode = '401';
    const tavily = createTavilyProvider({
      apiKey: 'bad-key',
      baseUrl: `${baseUrl}/tavily`,
    });
    const res = await tavily.search('test');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('UNAUTHENTICATED');
    }
    expect(tavilyRequests).toBe(1);
  });
});
