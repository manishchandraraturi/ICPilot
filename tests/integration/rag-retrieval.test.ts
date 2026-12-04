import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { agentEvents } from '@/lib/db/schema/infra-billing-agents';
import { sourceChunks, sources } from '@/lib/db/schema/intake-icp';
import { organizations } from '@/lib/db/schema/tenancy';
import { EMBED_DIM } from '@/lib/llm';
import { ingestAndIndexUrl, retrieveRelevantChunks } from '@/lib/rag';
import { createScraper } from '@/lib/scrape';

const orgA = randomUUID();
const orgB = randomUUID();
let server: http.Server;
let baseUrl = '';

function makeDeterministicVector(text: string): number[] {
  const lower = text.toLowerCase();
  const isTreasury = lower.includes('treasury') || lower.includes('liquidity');
  return Array.from({ length: EMBED_DIM }, (_, i) => {
    if (i === 0) return isTreasury ? 0.99 : 0.01;
    if (i === 1) return isTreasury ? 0.01 : 0.99;
    return 0.001;
  });
}

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values([
    { id: orgA, name: 'P6c RAG Org A' },
    { id: orgB, name: 'P6c RAG Org B' },
  ]);

  server = http.createServer((req, res) => {
    if (req.url === '/filings/10-k') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<html><head><title>Form 10-K</title></head><body><article><h1>Annual Filing</h1><p>B2B treasury liquidity software for enterprise CFOs.</p></article></body></html>',
      );
      return;
    }
    if (req.url === '/jobs/robotics') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<html><head><title>Robotics Engineer</title></head><body><article><h1>Warehouse Robotics</h1><p>Responsibilities: build autonomous warehouse robots. Apply now.</p></article></body></html>',
      );
      return;
    }
    if (req.url === '/v1/embeddings') {
      let body = '';
      req.on('data', (c) => {
        body += c;
      });
      req.on('end', () => {
        const parsed = JSON.parse(body) as { input?: string };
        const vec = makeDeterministicVector(parsed.input ?? '');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            data: [{ embedding: vec }],
            usage: { prompt_tokens: 10 },
          }),
        );
      });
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
  const db = getDb();
  await db.delete(sourceChunks).where(eq(sourceChunks.orgId, orgA));
  await db.delete(sources).where(eq(sources.orgId, orgA));
  await db.delete(agentEvents).where(eq(agentEvents.orgId, orgA));
  await db.delete(organizations).where(eq(organizations.id, orgA));
  await db.delete(organizations).where(eq(organizations.id, orgB));
});

describe('P6/6c Postgres pgvector integration: RAG indexing & retrieval', () => {
  it('indexes 768-dim chunks, ranks matching filing highest, and isolates orgB', async () => {
    process.env.LLM_FALLBACK_BASE_URL = `${baseUrl}/v1`;
    process.env.LLM_FALLBACK_API_KEY = 'test-key';

    const scraper = createScraper({
      domainDelayMs: 0,
      respectRobots: false,
      allowUnsafeLoopbackForTest: true,
    });

    const f1 = await ingestAndIndexUrl({
      orgId: orgA,
      url: `${baseUrl}/filings/10-k`,
      scraper,
    });
    expect(f1.ok).toBe(true);

    const f2 = await ingestAndIndexUrl({
      orgId: orgA,
      url: `${baseUrl}/jobs/robotics`,
      scraper,
    });
    expect(f2.ok).toBe(true);

    const hitsA = await retrieveRelevantChunks({
      orgId: orgA,
      query: 'treasury liquidity software',
      k: 2,
    });
    expect(hitsA.ok).toBe(true);
    if (hitsA.ok) {
      expect(hitsA.value.length).toBeGreaterThanOrEqual(1);
      expect(hitsA.value[0]?.sourceType).toBe('filing');
      expect(hitsA.value[0]?.similarity).toBeGreaterThan(0.9);
    }

    const hitsB = await retrieveRelevantChunks({
      orgId: orgB,
      query: 'treasury liquidity software',
      k: 5,
    });
    expect(hitsB.ok).toBe(true);
    if (hitsB.ok) {
      expect(hitsB.value).toEqual([]);
    }
  });
});
