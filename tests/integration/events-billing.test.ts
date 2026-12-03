import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertCredits, consumeCreditsAndLog, meter } from '@/lib/billing';
import { getDb } from '@/lib/db/client';
import { costLedger, creditWallet, usageEvents } from '@/lib/db/schema/infra-billing-agents';
import { organizations } from '@/lib/db/schema/tenancy';
import { emitAgentEvent, listAgentEvents } from '@/lib/events';

const testOrgId = randomUUID();

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P3c Integration Org',
  });
  await db.insert(creditWallet).values({
    orgId: testOrgId,
    balance: '5.00',
  });
});

afterAll(async () => {
  const db = getDb();
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P3/3c Postgres integration: agent_events & billing meter', () => {
  it('emits sanitized agent_events and filters by runId', async () => {
    const runA = randomUUID();
    const runB = randomUUID();

    const evA = await emitAgentEvent({
      orgId: testOrgId,
      runId: runA,
      type: 'search',
      message: 'Searching Tavily',
      data: { apiKey: 'secret-value-123', query: 'AI GTM' },
    });
    expect(evA.ok).toBe(true);
    if (evA.ok) {
      expect(evA.value.data.apiKey).toBe('[REDACTED]');
    }

    await emitAgentEvent({
      orgId: testOrgId,
      runId: runB,
      type: 'graph',
      message: 'Graph query',
      data: { nodes: 3 },
    });

    const listedA = await listAgentEvents({ orgId: testOrgId, runId: runA });
    expect(listedA.ok).toBe(true);
    if (listedA.ok) {
      expect(listedA.value).toHaveLength(1);
      expect(listedA.value[0]?.message).toBe('Searching Tavily');
    }
  });

  it('records meter(), deducts credits via consumeCreditsAndLog, and refuses at 0.00 balance', async () => {
    await meter(testOrgId, 'graph_queries_evaluated', 2, { query: 'warm_paths' });

    const db = getDb();
    const usageRows = await db
      .select()
      .from(usageEvents)
      .where(
        and(
          eq(usageEvents.orgId, testOrgId),
          eq(usageEvents.eventName, 'graph_queries_evaluated'),
        ),
      );
    expect(usageRows.length).toBeGreaterThanOrEqual(1);
    expect(usageRows[0]?.synced).toBe(false);

    const okCredits = await assertCredits(testOrgId, 'enrich', 1);
    expect(okCredits.ok).toBe(true);

    const consumed = await consumeCreditsAndLog({
      orgId: testOrgId,
      kind: 'enrich',
      units: 1,
    });
    expect(consumed.ok).toBe(true);
    if (consumed.ok) {
      expect(consumed.value.newBalance).toBe(0);
      expect(consumed.value.creditsCharged).toBe(5);
    }

    const ledgerRows = await db
      .select()
      .from(costLedger)
      .where(eq(costLedger.orgId, testOrgId));
    expect(ledgerRows.length).toBe(1);

    const exhausted = await assertCredits(testOrgId, 'enrich', 1);
    expect(exhausted.ok).toBe(false);
    if (!exhausted.ok) {
      expect(exhausted.error.code).toBe('CREDITS_EXHAUSTED');
    }
  });
});
