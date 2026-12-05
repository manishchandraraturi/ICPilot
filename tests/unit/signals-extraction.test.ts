import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { extractSignalsFromSources } from '@/lib/signals';

describe('P10/10a signals extraction (untrusted <source> + URL allowlist)', () => {
  let server: http.Server;

  beforeAll(async () => {
    server = http.createServer((_req, res) => {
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
                      detail: 'Scaling GTM ops',
                      strength: 0.85,
                      quote: 'Acme Cloud is hiring a VP of Revenue Operations.',
                      source_url: 'https://acme.example/careers',
                      detected_at: null,
                    },
                    {
                      type: 'renewal_window',
                      title: 'Q4 renewal evaluation',
                      detail: 'Evaluating replacements',
                      strength: 0.9,
                      quote: 'Acme Cloud is evaluating replacements ahead of Q4 renewal.',
                      source_url: 'https://unlisted.example/fake',
                      detected_at: null,
                    },
                  ],
                  competitor_usages: [
                    {
                      competitor_name: 'LegacyCRM',
                      quote: 'Acme Cloud currently uses LegacyCRM for outbound sequences.',
                      source_url: 'https://acme.example/careers',
                    },
                  ],
                }),
              },
            },
          ],
          usage: { prompt_tokens: 80, completion_tokens: 60 },
        }),
      );
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    process.env.LLM_FALLBACK_BASE_URL = `http://127.0.0.1:${addr.port}/v1`;
    process.env.LLM_FALLBACK_API_KEY = 'test-key';
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('extracts signals and competitor_usages and filters unknown source_url', async () => {
    const res = await extractSignalsFromSources({
      orgId: 'org-1',
      companyName: 'Acme Cloud',
      companyDomain: 'acme.example',
      competitorNames: ['LegacyCRM'],
      sources: [
        {
          id: 'src-1',
          url: 'https://acme.example/careers',
          title: 'Careers',
          sourceType: 'job_posting',
          text: 'Acme Cloud is hiring a VP of Revenue Operations. Acme Cloud currently uses LegacyCRM for outbound sequences.',
          fetchedAt: new Date().toISOString(),
        },
      ],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.signals).toHaveLength(1);
    expect(res.value.signals[0]?.type).toBe('job_posting');
    expect(res.value.competitor_usages).toHaveLength(1);
    expect(res.value.competitor_usages[0]?.competitor_name).toBe('LegacyCRM');
  });

  it('returns empty output without calling LLM when sources is empty', async () => {
    const res = await extractSignalsFromSources({
      orgId: 'org-1',
      companyName: 'Acme Cloud',
      sources: [],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.signals).toEqual([]);
    expect(res.value.competitor_usages).toEqual([]);
  });
});
