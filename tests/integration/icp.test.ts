import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { icpVersions, intake, products } from '@/lib/db/schema/intake-icp';
import { agentEvents } from '@/lib/db/schema/infra-billing-agents';
import { organizations } from '@/lib/db/schema/tenancy';
import { generateIcpVersion, listIcpVersions } from '@/lib/icp';
import { getOrCreateActiveIntake, intakeDataSchema, saveIntakeForm } from '@/lib/intake';

const testOrgId = randomUUID();
let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P5 Integration Org',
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
                  industries: [
                    {
                      value: { name: 'Software Publishers', naics_code: '513210', sic_code: '7372' },
                      rationale: 'Targets SaaS teams',
                      specificity: 'concrete',
                      evidence: [{ kind: 'intake', ref: 'features', quote: 'ICP Engine' }],
                    },
                  ],
                  headcount_tiers: [
                    {
                      value: { label: 'Mid-Market', min_employees: 50, max_employees: 500 },
                      rationale: 'Matches customer size',
                      specificity: 'concrete',
                      evidence: [{ kind: 'intake', ref: 'reference_customers', quote: 'Northstar Ops' }],
                    },
                  ],
                  revenue_bands: [
                    {
                      value: { label: '$5M-$50M ARR', min_arr_usd: 5_000_000, max_arr_usd: 50_000_000 },
                      rationale: 'Matches ACV',
                      specificity: 'broad',
                      evidence: [],
                    },
                  ],
                  personas: [
                    {
                      value: { role_label: 'VP Sales', titles: ['VP of Sales'], seniority: 'vp' },
                      rationale: 'Primary buyer',
                      specificity: 'concrete',
                      evidence: [{ kind: 'intake', ref: 'one_liner', quote: 'AI GTM platform' }],
                    },
                  ],
                  trigger_events: [
                    {
                      value: { type: 'exec_hire', description: 'New VP Sales hired', weight: 0.85 },
                      rationale: 'Buying signal',
                      specificity: 'concrete',
                      evidence: [{ kind: 'intake', ref: 'features', quote: 'Graph Reasoning' }],
                    },
                  ],
                  geography: [
                    {
                      value: { region: 'North America', countries: ['US', 'CA'] },
                      rationale: 'Stated in geography_notes',
                      specificity: 'concrete',
                      evidence: [{ kind: 'intake', ref: 'geography_notes', quote: 'US & EU' }],
                    },
                  ],
                }),
              },
            },
          ],
          usage: { prompt_tokens: 40, completion_tokens: 30 },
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
  await db.delete(icpVersions).where(eq(icpVersions.orgId, testOrgId));
  await db.delete(agentEvents).where(eq(agentEvents.orgId, testOrgId));
  await db.delete(intake).where(eq(intake.orgId, testOrgId));
  await db.delete(products).where(eq(products.orgId, testOrgId));
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P5/5a Postgres integration: versioned icp_versions', () => {
  it('generates sequential draft icp_versions (v1, v2) with deterministic confidence scores', async () => {
    process.env.LLM_FALLBACK_BASE_URL = baseUrl;
    process.env.LLM_FALLBACK_API_KEY = 'test-key';

    const active = await getOrCreateActiveIntake(testOrgId);
    expect(active.ok).toBe(true);
    if (!active.ok) return;

    await saveIntakeForm({
      orgId: testOrgId,
      productId: active.value.productId,
      data: intakeDataSchema.parse({
        product_name: 'ICPilot',
        one_liner: 'AI GTM platform',
        features: ['ICP Engine', 'Graph Reasoning'],
        capabilities: ['Enrichment'],
        constraints: ['EU GDPR'],
        reference_customers: [{ name: 'Northstar Ops', outcome: '3x reply rate' }],
        pricing: { model: 'Seat', tiers: ['Pro'], acv_min: 12000, acv_max: 48000 },
        geography_notes: 'US & EU',
      }),
    });

    const v1 = await generateIcpVersion({ orgId: testOrgId });
    expect(v1.ok).toBe(true);
    if (v1.ok) {
      expect(v1.value.version).toBe(1);
      expect(v1.value.status).toBe('draft');
      expect(v1.value.fields.revenue_bands[0]?.confidence).toBeLessThanOrEqual(0.3);
    }

    const v2 = await generateIcpVersion({ orgId: testOrgId });
    expect(v2.ok).toBe(true);
    if (v2.ok) {
      expect(v2.value.version).toBe(2);
    }

    const listed = await listIcpVersions(testOrgId);
    expect(listed.ok).toBe(true);
    if (listed.ok) {
      expect(listed.value).toHaveLength(2);
      expect(listed.value[0]?.version).toBe(2);
    }
  });
});
