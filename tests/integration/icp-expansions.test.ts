import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { agentEvents } from '@/lib/db/schema/infra-billing-agents';
import { expansionSegments, icpVersions, intake, products } from '@/lib/db/schema/intake-icp';
import { organizations } from '@/lib/db/schema/tenancy';
import {
  approveIcpVersion,
  decideExpansionSegment,
  generateExpansionSegments,
  getAcceptedExpansionsForIcp,
} from '@/lib/icp';
import { getOrCreateActiveIntake, intakeDataSchema, saveIntakeForm } from '@/lib/intake';

const testOrgId = randomUUID();
const testUserId = randomUUID();
let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P5c Expansions Integration Org',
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
                  expansions: [
                    {
                      segment: 'FinTech Compliance',
                      kind: 'adjacent',
                      reasoning: 'Shared GDPR and audit needs',
                      specificity: 'concrete',
                      evidence: [{ kind: 'intake', ref: 'constraints', quote: 'EU GDPR' }],
                      candidate_source_ids: ['00000000-0000-0000-0000-000000000999'],
                    },
                    {
                      segment: 'HealthTech RevOps',
                      kind: 'emerging_vertical',
                      reasoning: 'Growing outbound teams',
                      specificity: 'broad',
                      evidence: [],
                      candidate_source_ids: [],
                    },
                    {
                      segment: 'LegalTech',
                      kind: 'non_obvious',
                      reasoning: 'Citation-heavy workflows',
                      specificity: 'concrete',
                      evidence: [{ kind: 'intake', ref: 'features', quote: 'ICP Engine' }],
                      candidate_source_ids: [],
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
  await db.delete(expansionSegments).where(eq(expansionSegments.orgId, testOrgId));
  await db.delete(icpVersions).where(eq(icpVersions.orgId, testOrgId));
  await db.delete(agentEvents).where(eq(agentEvents.orgId, testOrgId));
  await db.delete(intake).where(eq(intake.orgId, testOrgId));
  await db.delete(products).where(eq(products.orgId, testOrgId));
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P5/5c Postgres integration: approval & expansion decisions', () => {
  it('enforces single approved ICP version and filters accepted/adjusted expansions', async () => {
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
        features: ['ICP Engine'],
        capabilities: ['Enrichment'],
        constraints: ['EU GDPR'],
        reference_customers: [{ name: 'Acme', outcome: '2x' }],
        pricing: { model: 'Seat', acv_min: 10000, acv_max: 50000 },
      }),
    });

    const db = getDb();
    const baseFields = {
      industries: [
        {
          value: { name: 'Software Publishers', naics_code: '513210', sic_code: '7372' },
          confidence: 0.8,
          rationale: 'Core',
          evidence: [],
        },
      ],
      headcount_tiers: [
        {
          value: { label: 'Mid-Market', min_employees: 50, max_employees: 500 },
          confidence: 0.7,
          rationale: 'Core',
          evidence: [],
        },
      ],
      revenue_bands: [
        {
          value: { label: '$5M-$50M', min_arr_usd: 5_000_000, max_arr_usd: 50_000_000 },
          confidence: 0.7,
          rationale: 'Core',
          evidence: [],
        },
      ],
      personas: [
        {
          value: { role_label: 'VP Sales', titles: ['VP of Sales'], seniority: 'vp' as const },
          confidence: 0.8,
          rationale: 'Core',
          evidence: [],
        },
      ],
      trigger_events: [
        {
          value: { type: 'exec_hire' as const, description: 'New CRO', weight: 0.8 },
          confidence: 0.8,
          rationale: 'Core',
          evidence: [],
        },
      ],
      geography: [
        {
          value: { region: 'NA', countries: ['US'] },
          confidence: 0.8,
          rationale: 'Core',
          evidence: [],
        },
      ],
    };

    const [v1] = await db
      .insert(icpVersions)
      .values({
        orgId: testOrgId,
        productId: active.value.productId,
        version: 1,
        status: 'draft',
        fields: baseFields,
      })
      .returning();
    const [v2] = await db
      .insert(icpVersions)
      .values({
        orgId: testOrgId,
        productId: active.value.productId,
        version: 2,
        status: 'draft',
        fields: baseFields,
      })
      .returning();
    if (!v1 || !v2) return;

    const app1 = await approveIcpVersion({
      orgId: testOrgId,
      icpVersionId: v1.id,
      userId: testUserId,
    });
    expect(app1.ok).toBe(true);

    const app2 = await approveIcpVersion({
      orgId: testOrgId,
      icpVersionId: v2.id,
      userId: testUserId,
    });
    expect(app2.ok).toBe(true);

    const [v1After] = await db
      .select()
      .from(icpVersions)
      .where(eq(icpVersions.id, v1.id));
    expect(v1After?.status).toBe('archived');

    const genRes = await generateExpansionSegments({
      orgId: testOrgId,
      icpVersionId: v2.id,
    });
    expect(genRes.ok).toBe(true);
    if (!genRes.ok) return;

    expect(genRes.value).toHaveLength(3);
    expect(genRes.value[0]?.evidenceSourceIds).toEqual([]);

    const [s1, s2, s3] = genRes.value;
    if (!s1 || !s2 || !s3) return;

    await decideExpansionSegment({
      orgId: testOrgId,
      expansionId: s1.id,
      userId: testUserId,
      action: 'accept',
    });
    await decideExpansionSegment({
      orgId: testOrgId,
      expansionId: s2.id,
      userId: testUserId,
      action: 'adjust',
      patch: { segment: 'Digital Health RevOps' },
    });
    await decideExpansionSegment({
      orgId: testOrgId,
      expansionId: s3.id,
      userId: testUserId,
      action: 'dismiss',
    });

    const accepted = await getAcceptedExpansionsForIcp(testOrgId, v2.id);
    expect(accepted.ok).toBe(true);
    if (accepted.ok) {
      expect(accepted.value).toHaveLength(2);
    }
  });
});
