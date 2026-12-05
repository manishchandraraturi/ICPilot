import http from 'node:http';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { companies, organizations, signals, sources } from '@/lib/db/schema';
import { ingestSignalsForCompany } from '@/lib/signals';

describe('P10/10a signal ingestion integration (live Postgres)', () => {
  let server: http.Server;
  let testOrgId: string;
  let companyId: string;
  let sourceId: string;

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
                      title: 'Raised Series B',
                      detail: '$25M Series B',
                      strength: 0.9,
                      quote: 'Acme Corp announced a $25M Series B today.',
                      competitorName: null,
                    },
                  ],
                }),
              },
            },
          ],
          usage: { prompt_tokens: 50, completion_tokens: 40 },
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
      .values({ name: `Signal Test Org ${Date.now()}` })
      .returning();
    if (!org) throw new Error('Failed to create org');
    testOrgId = org.id;

    const [comp] = await db
      .insert(companies)
      .values({ orgId: testOrgId, name: 'Acme Corp', domain: 'acme.example' })
      .returning();
    if (!comp) throw new Error('Failed to create company');
    companyId = comp.id;

    const [src] = await db
      .insert(sources)
      .values({
        orgId: testOrgId,
        url: 'https://acme.example/press',
        sourceType: 'press_release',
        contentHash: `hash-${Date.now()}`,
        text: 'Acme Corp announced a $25M Series B today.',
      })
      .returning();
    if (!src) throw new Error('Failed to create source');
    sourceId = src.id;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('persists verified signals to Postgres and deduplicates on repeat ingestion', async () => {
    const first = await ingestSignalsForCompany({
      orgId: testOrgId,
      companyId,
      companyName: 'Acme Corp',
      sourceId,
      sourceUrl: 'https://acme.example/press',
      rawText: 'Acme Corp announced a $25M Series B today.',
    });

    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.insertedCount).toBe(1);

    const db = getDb();
    const rows = await db.select().from(signals).where(eq(signals.companyId, companyId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.quote).toBe('Acme Corp announced a $25M Series B today.');

    const second = await ingestSignalsForCompany({
      orgId: testOrgId,
      companyId,
      companyName: 'Acme Corp',
      sourceId,
      sourceUrl: 'https://acme.example/press',
      rawText: 'Acme Corp announced a $25M Series B today.',
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value.insertedCount).toBe(0);
  });
});
