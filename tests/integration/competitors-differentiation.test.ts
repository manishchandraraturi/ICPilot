import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  COMPETITORS_JOB_TYPE,
  createCompetitorsStepHandler,
  listCompetitorsForOrg,
} from '@/lib/competitors';
import { getDb } from '@/lib/db/client';
import { organizations } from '@/lib/db/schema';
import { getOrCreateActiveIntake, saveIntakeForm } from '@/lib/intake/service';
import { createJob, registerJobHandler, runJobStep } from '@/lib/jobs';
import type { LlmClient } from '@/lib/llm/types';
import { ok } from '@/lib/result';
import { createScraper } from '@/lib/scrape';
import type { SearchProvider } from '@/lib/search';

function make768Embedding(seed: number): number[] {
  const vec = new Array<number>(768).fill(0);
  vec[seed % 768] = 1;
  return vec;
}

describe('P8/8b competitors differentiation & job handler integration (live Postgres)', () => {
  let webServer: http.Server;
  let webBaseUrl = '';

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    webServer = http.createServer((req, res) => {
      if (req.url === '/robots.txt') {
        res.setHeader('Content-Type', 'text/plain');
        res.end('User-agent: *\nAllow: /\n');
        return;
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        '<html><body><article><h1>RivalCRM Inc</h1><p>RivalCRM Inc (rivalcrm.example) is a direct sales intelligence suite focused on bulk email blasts without citation verification. Pricing is enterprise custom.</p></article></body></html>',
      );
    });

    await new Promise<void>((resolve) => {
      webServer.listen(0, '127.0.0.1', () => {
        const addr = webServer.address();
        if (addr && typeof addr === 'object') {
          webBaseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => webServer.close(() => resolve()));
  });

  it('runs multi-step competitors job (discover -> differentiate) and drops uncited claims', async () => {
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: 'P8b Differentiation Org' })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to insert org');

    const activeIntake = await getOrCreateActiveIntake(org.id);
    if (!activeIntake.ok) throw new Error('Failed to create intake');
    const savedIntake = await saveIntakeForm({
      orgId: org.id,
      productId: activeIntake.value.productId,
      data: {
        ...activeIntake.value.data,
        product_name: 'SignalFlow AI',
        one_liner: 'AI GTM engine',
        features: ['Deterministic quote verification', 'Neo4j warm-path graph'],
      },
    });
    if (!savedIntake.ok) throw new Error('Failed to save intake');

    const mockSearchProvider: SearchProvider = {
      name: 'tavily',
      async search() {
        return ok([
          { url: `${webBaseUrl}/rivalcrm`, title: 'RivalCRM Inc', snippet: 'Sales intelligence', score: 0.9 },
        ]);
      },
    };

    const mockLlmClient: LlmClient = {
      async generateObject(req) {
        if ((req.system ?? '').toLowerCase().includes('search queries')) {
          return ok({ queries: ['sales intelligence competitors'] }) as never;
        }
        if ((req.system ?? '').toLowerCase().includes('compare our product')) {
          return ok({
            positioning: 'Bulk outreach suite without citation verification.',
            value_props: [
              {
                point: 'Bulk email blasts',
                category: 'workflow',
                quote: 'RivalCRM Inc (rivalcrm.example) is a direct sales intelligence suite focused on bulk email blasts without citation verification.',
                source_url: `${webBaseUrl}/rivalcrm`,
              },
            ],
            advantages_vs_us: [
              {
                point: 'High-volume email blasts',
                category: 'workflow',
                quote: 'RivalCRM Inc (rivalcrm.example) is a direct sales intelligence suite focused on bulk email blasts without citation verification.',
                source_url: `${webBaseUrl}/rivalcrm`,
              },
              {
                point: 'Fabricated uncited advantage',
                category: 'other',
                quote: 'Invented quote not on page.',
                source_url: `${webBaseUrl}/rivalcrm`,
              },
            ],
            differentiators_ours: [
              {
                point: 'Deterministic quote verification',
                category: 'trust_citations',
                quote: 'Deterministic quote verification.',
                source_url: 'intake://product',
              },
            ],
          }) as never;
        }
        return ok({
          competitors: [
            {
              name: 'RivalCRM Inc',
              domain: 'rivalcrm.example',
              kind: 'direct',
              summary: 'Direct sales intelligence suite focused on bulk email blasts.',
              claims: [
                {
                  category: 'positioning',
                  claim: 'Bulk email blasts without citation verification',
                  quote: 'RivalCRM Inc (rivalcrm.example) is a direct sales intelligence suite focused on bulk email blasts without citation verification.',
                  source_url: `${webBaseUrl}/rivalcrm`,
                },
              ],
              pricing: {
                is_public: false,
                model: null,
                tiers: [],
                price_notes: 'Pricing not public',
                quote: null,
                source_url: null,
              },
            },
          ],
        }) as never;
      },
      async generateText() {
        return ok('');
      },
      async embed() {
        return ok(make768Embedding(1));
      },
    };

    const scraper = createScraper({ allowUnsafeLoopbackForTest: true, domainDelayMs: 0 });
    registerJobHandler(
      COMPETITORS_JOB_TYPE,
      createCompetitorsStepHandler({
        llmClient: mockLlmClient,
        scraper,
        searchProviders: [mockSearchProvider],
      }),
    );

    const created = await createJob({
      orgId: org.id,
      type: COMPETITORS_JOB_TYPE,
      params: { maxQueries: 1, maxPages: 3 },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    let done = false;
    let steps = 0;
    while (!done && steps < 5) {
      steps += 1;
      const stepRes = await runJobStep({ orgId: org.id, jobId: created.value.id });
      expect(stepRes.ok).toBe(true);
      if (!stepRes.ok) break;
      done = stepRes.value.done;
    }
    expect(done).toBe(true);

    const listed = await listCompetitorsForOrg({ orgId: org.id });
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;

    expect(listed.value.competitors).toHaveLength(1);
    const rival = listed.value.competitors[0]!;
    expect(rival.category).toBe('direct');
    expect(rival.positioning).toContain('Bulk outreach');
    expect(rival.advantagesVsUs).toHaveLength(1);
    expect(rival.advantagesVsUs[0]?.point).toBe('High-volume email blasts');
    expect(rival.differentiatorsOurs).toHaveLength(1);
    expect(rival.differentiatorsOurs[0]?.url).toBe('intake://product');
    expect(rival.pricing.isPublic).toBe(false);
    expect(rival.pricing.priceText).toBe('Pricing not public');
  });
});
