import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { intake, intakeMessages, products } from '@/lib/db/schema/intake-icp';
import { organizations } from '@/lib/db/schema/tenancy';
import {
  getOrCreateActiveIntake,
  intakeDataSchema,
  listIntakeMessages,
  runIntakeChatTurn,
  saveIntakeForm,
} from '@/lib/intake';

const testOrgId = randomUUID();
let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P4 Integration Org',
  });

  server = http.createServer((req, res) => {
    if (req.url === '/v1/chat/completions') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  extracted: {
                    product_name: 'ICPilot',
                    one_liner: 'AI GTM Engine',
                    features: ['Citation-first discovery'],
                    capabilities: ['Graph reasoning'],
                    constraints: ['EU GDPR'],
                    reference_customers: [],
                    pricing: {
                      model: null,
                      tiers: [],
                      acv_min: null,
                      acv_max: null,
                      currency: 'USD',
                    },
                    geography_notes: null,
                  },
                  assistant_reply: 'Captured features and constraints. What is your pricing?',
                }),
              },
            },
          ],
          usage: { prompt_tokens: 30, completion_tokens: 20 },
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
        baseUrl = `http://127.0.0.1:${addr.port}/v1`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  const db = getDb();
  await db.delete(intakeMessages).where(eq(intakeMessages.orgId, testOrgId));
  await db.delete(intake).where(eq(intake.orgId, testOrgId));
  await db.delete(products).where(eq(products.orgId, testOrgId));
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P4 Postgres integration: products, intake, and intake_messages', () => {
  it('creates active intake with completeness 0 and persists full saveIntakeForm round-trip', async () => {
    const initial = await getOrCreateActiveIntake(testOrgId);
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;

    expect(initial.value.completeness).toBe(0);
    expect(initial.value.isDemo).toBe(false);

    const payload = intakeDataSchema.parse({
      product_name: 'ICPilot Engine',
      one_liner: 'Citation-verified AI GTM platform',
      features: ['ICP Engine', 'Graph Reasoning'],
      capabilities: ['Multi-vendor enrichment'],
      constraints: ['EU GDPR'],
      reference_customers: [
        { name: 'Northstar Ops', industry: 'SaaS', size: '50-200', outcome: '3x reply rate' },
      ],
      pricing: {
        model: 'Seat + Credits',
        tiers: ['Starter', 'Growth'],
        acv_min: 12000,
        acv_max: 60000,
        currency: 'USD',
      },
      geography_notes: 'US & EU',
    });

    const saved = await saveIntakeForm({
      orgId: testOrgId,
      productId: initial.value.productId,
      data: payload,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    expect(saved.value.completeness).toBe(1);
    expect(saved.value.missingFields).toEqual([]);
    expect(saved.value.isDemo).toBe(false);
  });

  it('persists intake_messages and synchronizes chat extraction with form edits in Postgres', async () => {
    process.env.LLM_FALLBACK_BASE_URL = baseUrl;
    process.env.LLM_FALLBACK_API_KEY = 'test-key';

    const chatRes = await runIntakeChatTurn({
      orgId: testOrgId,
      userMessage: 'We built ICPilot with citation-first discovery and EU GDPR.',
    });
    expect(chatRes.ok).toBe(true);
    if (!chatRes.ok) return;

    expect(chatRes.value.messages.length).toBeGreaterThanOrEqual(2);
    expect(chatRes.value.record.data.features).toContain('Citation-first discovery');

    const msgs = await listIntakeMessages(testOrgId, chatRes.value.record.intakeId);
    expect(msgs.ok).toBe(true);
    if (msgs.ok) {
      expect(msgs.value.some((m) => m.role === 'user')).toBe(true);
      expect(msgs.value.some((m) => m.role === 'assistant')).toBe(true);
    }
  });
});
