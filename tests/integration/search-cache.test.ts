import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { agentEvents, apiCache, providerQuota } from '@/lib/db/schema/infra-billing-agents';
import { organizations } from '@/lib/db/schema/tenancy';
import { createTavilyProvider, executeWebSearch } from '@/lib/search';

const testOrgId = randomUUID();
let server: http.Server;
let baseUrl = '';
let httpHitCount = 0;

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P6a Search Cache Org',
  });

  server = http.createServer((req, res) => {
    if (req.url === '/search') {
      httpHitCount++;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          results: [
            {
              url: 'https://fintech.example/compliance',
              title: 'Fintech Compliance',
              content: 'Automated compliance workflows',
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
  const db = getDb();
  await db.delete(apiCache).where(eq(apiCache.orgId, testOrgId));
  await db.delete(providerQuota).where(eq(providerQuota.orgId, testOrgId));
  await db.delete(agentEvents).where(eq(agentEvents.orgId, testOrgId));
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P6/6a Postgres integration: search cache & quota', () => {
  it('serves normalized repeat search from api_cache without extra HTTP call or quota charge', async () => {
    const tavily = createTavilyProvider({ apiKey: 'test-key', baseUrl });

    const first = await executeWebSearch({
      orgId: testOrgId,
      query: 'B2B fintech compliance software',
      providers: [tavily],
    });
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.value.cached).toBe(false);
      expect(first.value.provider).toBe('tavily');
      expect(first.value.hits).toHaveLength(1);
    }
    expect(httpHitCount).toBe(1);

    const second = await executeWebSearch({
      orgId: testOrgId,
      query: '  b2b   fintech compliance software  ',
      providers: [tavily],
    });
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.value.cached).toBe(true);
      expect(second.value.hits).toHaveLength(1);
    }
    expect(httpHitCount).toBe(1);

    const db = getDb();
    const [quotaRow] = await db
      .select()
      .from(providerQuota)
      .where(and(eq(providerQuota.orgId, testOrgId), eq(providerQuota.provider, 'tavily')))
      .limit(1);
    expect(quotaRow?.used).toBe(1);
  });
});
