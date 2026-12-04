import http from 'node:http';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { discoverCompetitors } from '@/lib/competitors';
import { getDb } from '@/lib/db/client';
import {
  competitorClaims,
  competitorPricing,
  competitors,
  organizations,
} from '@/lib/db/schema';
import { getOrCreateActiveIntake, saveIntakeForm } from '@/lib/intake/service';
import type { LlmClient } from '@/lib/llm/types';
import { ok } from '@/lib/result';
import { createScraper } from '@/lib/scrape';
import type { SearchProvider } from '@/lib/search';

function make768Embedding(seed: number): number[] {
  const vec = new Array<number>(768).fill(0);
  vec[seed % 768] = 1;
  return vec;
}

describe('P8/8a competitors discovery pipeline integration (live Postgres)', () => {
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
      if (req.url === '/pulseops') {
        res.end(
          '<html><body><article><h1>PulseOps Inc</h1><p>PulseOps Inc (pulseops.example) is a direct revenue intelligence platform offering automated pipeline forecasting. PulseOps pricing starts at $1,200 per month for Growth teams.</p></article></body></html>',
        );
        return;
      }
      res.end(
        '<html><body><article><h1>Manual Spreadsheet Workflows</h1><p>Manual Spreadsheet Workflows (sheetops.example) are an alternative approach used by early-stage RevOps teams; contact sales for custom enterprise terms.</p></article></body></html>',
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

  it('discovers direct + alternative competitors, verifies claims, and enforces Pricing not public', async () => {
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: 'P8a Competitors Org' })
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
        one_liner: 'AI revenue intelligence and pipeline forecasting',
        features: ['Pipeline forecasting', 'Citation-backed discovery'],
      },
    });
    if (!savedIntake.ok) throw new Error('Failed to save intake');

    const mockSearchProvider: SearchProvider = {
      name: 'tavily',
      async search() {
        return ok([
          { url: `${webBaseUrl}/pulseops`, title: 'PulseOps Inc', snippet: 'Revenue intelligence', score: 0.95 },
          { url: `${webBaseUrl}/sheetops`, title: 'Manual Spreadsheet Workflows', snippet: 'Spreadsheets', score: 0.8 },
        ]);
      },
    };

    const mockLlmClient: LlmClient = {
      async generateObject(req) {
        if (req.prompt.toLowerCase().includes('maxqueries') || (req.system ?? '').toLowerCase().includes('search queries')) {
          return ok({
            queries: ['revenue intelligence competitors pricing'],
          }) as never;
        }
        return ok({
          competitors: [
            {
              name: 'PulseOps Inc',
              domain: 'pulseops.example',
              kind: 'direct',
              summary: 'Direct revenue intelligence platform offering automated pipeline forecasting.',
              claims: [
                {
                  category: 'positioning',
                  claim: 'Automated pipeline forecasting',
                  quote: 'PulseOps Inc (pulseops.example) is a direct revenue intelligence platform offering automated pipeline forecasting.',
                  source_url: `${webBaseUrl}/pulseops`,
                },
              ],
              pricing: {
                is_public: true,
                model: 'Tiered SaaS',
                tiers: ['Growth ($1,200/mo)'],
                price_notes: 'Starts at $1,200 per month',
                quote: 'PulseOps pricing starts at $1,200 per month for Growth teams.',
                source_url: `${webBaseUrl}/pulseops`,
              },
            },
            {
              name: 'Manual Spreadsheet Workflows',
              domain: 'sheetops.example',
              kind: 'alternative',
              summary: 'Alternative spreadsheet-based workflow used by early-stage RevOps teams.',
              claims: [
                {
                  category: 'positioning',
                  claim: 'Used by early-stage RevOps teams',
                  quote: 'Manual Spreadsheet Workflows (sheetops.example) are an alternative approach used by early-stage RevOps teams; contact sales for custom enterprise terms.',
                  source_url: `${webBaseUrl}/sheetops`,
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
    const res = await discoverCompetitors({
      orgId: org.id,
      maxQueries: 1,
      maxPages: 4,
      llmClient: mockLlmClient,
      scraper,
      searchProviders: [mockSearchProvider],
    });

    expect(res.ok ? null : res.error).toBeNull();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.competitorsSaved).toBe(2);
    expect(res.value.verifiedClaims).toBe(2);

    const savedComps = await db.select().from(competitors).where(eq(competitors.orgId, org.id));
    expect(savedComps).toHaveLength(2);
    expect(savedComps.every((c) => c.isDemo === false)).toBe(true);

    const pulseops = savedComps.find((c) => c.name === 'PulseOps Inc');
    const sheetops = savedComps.find((c) => c.name === 'Manual Spreadsheet Workflows');
    expect(pulseops?.category).toBe('direct');
    expect(sheetops?.category).toBe('alternative');

    const claims = await db.select().from(competitorClaims).where(eq(competitorClaims.orgId, org.id));
    expect(claims).toHaveLength(2);
    expect(claims.every((c) => c.verified === true)).toBe(true);

    const pricingRows = await db.select().from(competitorPricing).where(eq(competitorPricing.orgId, org.id));
    const pulsePrice = pricingRows.find((p) => p.competitorId === pulseops?.id);
    const sheetPrice = pricingRows.find((p) => p.competitorId === sheetops?.id);
    expect(pulsePrice?.isPublic).toBe(true);
    expect(sheetPrice?.isPublic).toBe(false);
    expect(sheetPrice?.priceText).toBe('Pricing not public');
  });
});
