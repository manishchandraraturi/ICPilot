import http from 'node:http';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { companies, icpVersions, leads, organizations, products, signals, sources } from '@/lib/db/schema';
import { getSignalRefreshStatus, refreshSignalsForOrg } from '@/lib/signals';

describe('P10/10b refreshSignalsForOrg integration (live Postgres)', () => {
  let server: http.Server;
  let testOrgId: string;
  let companyId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';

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
                      type: 'funding',
                      title: 'Veloce Logistics Series B',
                      detail: '$28M Series B',
                      strength: 0.9,
                      quote: 'Veloce Logistics announced Series B funding of $28M to expand warehouse automation.',
                      source_url: 'https://veloce.example/news',
                      detected_at: null,
                    },
                  ],
                  competitor_usages: [],
                }),
              },
            },
          ],
          usage: { prompt_tokens: 60, completion_tokens: 45 },
        }),
      );
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    process.env.LLM_FALLBACK_BASE_URL = `http://127.0.0.1:${addr.port}/v1`;
    process.env.LLM_FALLBACK_API_KEY = 'test-key';

    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: `Signals Refresh Test Org ${Date.now()}` })
      .returning();
    if (!org) throw new Error('Failed to create org');
    testOrgId = org.id;

    const [prod] = await db
      .insert(products)
      .values({ orgId: testOrgId, name: 'ICPilot' })
      .returning();
    if (!prod) throw new Error('Failed to create product');

    const [comp] = await db
      .insert(companies)
      .values({ orgId: testOrgId, name: 'Veloce Logistics', domain: 'veloce.example' })
      .returning();
    if (!comp) throw new Error('Failed to create company');
    companyId = comp.id;

    const [icp] = await db
      .insert(icpVersions)
      .values({ orgId: testOrgId, productId: prod.id, version: 1, status: 'approved', fields: {} })
      .returning();
    if (!icp) throw new Error('Failed to create icp');

    await db.insert(leads).values({
      orgId: testOrgId,
      productId: prod.id,
      icpVersionId: icp.id,
      companyId,
      stage: 'qualified',
      excluded: false,
      isDemo: false,
    });

    await db.insert(sources).values({
      orgId: testOrgId,
      url: 'https://veloce.example/news',
      sourceType: 'press_release',
      contentHash: `hash-${Date.now()}`,
      text: 'Veloce Logistics announced Series B funding of $28M to expand warehouse automation.',
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('refreshes signals, updates lastRefreshedAt, and deduplicates on repeat run', async () => {
    const first = await refreshSignalsForOrg({ orgId: testOrgId });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.newSignals).toBe(1);

    const status = await getSignalRefreshStatus(testOrgId, companyId);
    expect(status.ok).toBe(true);
    if (!status.ok) return;
    expect(status.value.lastRefreshedAt).not.toBeNull();
    expect(status.value.signalCount).toBe(1);

    const second = await refreshSignalsForOrg({ orgId: testOrgId });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value.newSignals).toBe(0);

    const db = getDb();
    const rows = await db.select().from(signals).where(eq(signals.companyId, companyId));
    expect(rows).toHaveLength(1);
  });
});
