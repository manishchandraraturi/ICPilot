import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncSignalToGraph } from '@/lib/graph/domain-sync';
import { extractSignalsFromSource } from '@/lib/signals';

describe('P10/10a signal extraction & graph sync', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        void body;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    signals: [
                      {
                        type: 'job_posting',
                        title: 'Hiring VP of Revenue Operations',
                        detail: 'Expanding GTM ops team',
                        strength: 0.85,
                        quote: 'We are hiring a VP of Revenue Operations to scale our GTM stack.',
                        competitorName: null,
                      },
                      {
                        type: 'competitor_usage',
                        title: 'Uses LegacyCRM',
                        detail: 'Mentioned in job post',
                        strength: 0.7,
                        quote: 'This quote does not exist anywhere in the source text.',
                        competitorName: 'LegacyCRM',
                      },
                    ],
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 100, completion_tokens: 80 },
          }),
        );
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    baseUrl = `http://127.0.0.1:${addr.port}/v1`;
    process.env.LLM_FALLBACK_BASE_URL = baseUrl;
    process.env.LLM_FALLBACK_API_KEY = 'test-key';
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('extracts signals with verbatim quotes and drops unverified hallucinated quotes', async () => {
    const res = await extractSignalsFromSource({
      orgId: 'org-1',
      companyName: 'Acme Corp',
      sourceUrl: 'https://acme.example/careers',
      rawText: 'Join Acme Corp! We are hiring a VP of Revenue Operations to scale our GTM stack.',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.signals).toHaveLength(1);
    expect(res.value.signals[0]?.type).toBe('job_posting');
    expect(res.value.droppedCount).toBe(1);
  });

  it('syncs HAS_SIGNAL and USES edges when competitor quote is present', async () => {
    const queries: string[] = [];
    const runner = async (cypher: string) => {
      queries.push(cypher);
    };

    const res = await syncSignalToGraph(
      {
        orgId: 'org-1',
        company: { id: 'c1', name: 'Acme Corp' },
        signal: {
          id: 's1',
          type: 'competitor_usage',
          title: 'Uses LegacyCRM',
          sourceUrl: 'https://acme.example/stack',
          strength: 0.8,
          detectedAt: new Date().toISOString(),
        },
        competitor: {
          id: 'comp1',
          name: 'LegacyCRM',
          category: 'direct',
          sourceUrl: 'https://acme.example/stack',
          quote: 'We currently run LegacyCRM.',
        },
      },
      runner,
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.synced).toBe(true);
    expect(res.value.usesSynced).toBe(true);
    expect(queries.some((q) => q.includes('HAS_SIGNAL'))).toBe(true);
    expect(queries.some((q) => q.includes('USES'))).toBe(true);
  });
});
