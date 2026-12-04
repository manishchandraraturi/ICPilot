import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { agentEvents } from '@/lib/db/schema/infra-billing-agents';
import { sources } from '@/lib/db/schema/intake-icp';
import { organizations } from '@/lib/db/schema/tenancy';
import { createScraper, ingestPublicUrl } from '@/lib/scrape';

const testOrgId = randomUUID();
let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P6b Scrape Sources Org',
  });

  server = http.createServer((req, res) => {
    if (req.url === '/press-release/series-b') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<html><head><title>Acme Series B</title></head><body><article><h1>Acme Raises Series B</h1><p>For immediate release: Acme Corp raised $25M to expand AI GTM.</p></article></body></html>',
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
  const db = getDb();
  await db.delete(sources).where(eq(sources.orgId, testOrgId));
  await db.delete(agentEvents).where(eq(agentEvents.orgId, testOrgId));
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P6/6b Postgres integration: sources persistence', () => {
  it('persists scraped press release to sources and deduplicates on (org_id, url, content_hash)', async () => {
    const scraper = createScraper({
      domainDelayMs: 0,
      respectRobots: false,
      allowUnsafeLoopbackForTest: true,
    });
    const url = `${baseUrl}/press-release/series-b`;

    const first = await ingestPublicUrl({ orgId: testOrgId, url, scraper });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    expect(first.value.sourceType).toBe('press');
    expect(first.value.isDemo).toBe(false);
    expect(first.value.contentHash).toHaveLength(64);

    const second = await ingestPublicUrl({ orgId: testOrgId, url, scraper });
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.value.id).toBe(first.value.id);
    }

    const db = getDb();
    const rows = await db.select().from(sources).where(eq(sources.orgId, testOrgId));
    expect(rows).toHaveLength(1);
  });
});
