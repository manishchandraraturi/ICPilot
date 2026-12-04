import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { agentEvents } from '@/lib/db/schema/infra-billing-agents';
import { icpVersions, intake, products } from '@/lib/db/schema/intake-icp';
import { organizations } from '@/lib/db/schema/tenancy';
import { listIcpVersions, updateIcpVersionAsNewVersion } from '@/lib/icp';
import { getOrCreateActiveIntake, intakeDataSchema, saveIntakeForm } from '@/lib/intake';

const testOrgId = randomUUID();

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P5b Edit Integration Org',
  });
});

afterAll(async () => {
  const db = getDb();
  await db.delete(icpVersions).where(eq(icpVersions.orgId, testOrgId));
  await db.delete(agentEvents).where(eq(agentEvents.orgId, testOrgId));
  await db.delete(intake).where(eq(intake.orgId, testOrgId));
  await db.delete(products).where(eq(products.orgId, testOrgId));
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P5/5b Postgres integration: versioned ICP editing', () => {
  it('creates immutable v2 from v1 on edit and rejects invalid NAICS codes', async () => {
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
        constraints: ['GDPR'],
        reference_customers: [{ name: 'Acme', outcome: '2x' }],
        pricing: { model: 'Seat', acv_min: 10000, acv_max: 50000 },
      }),
    });

    const db = getDb();
    const baseFields = {
      industries: [
        {
          value: { name: 'Software Publishers', naics_code: '513210', sic_code: '7372' },
          confidence: 0.5,
          rationale: 'Initial',
          evidence: [],
        },
      ],
      headcount_tiers: [
        {
          value: { label: 'Mid-Market', min_employees: 50, max_employees: 500 },
          confidence: 0.5,
          rationale: 'Initial',
          evidence: [],
        },
      ],
      revenue_bands: [
        {
          value: { label: '$5M-$50M', min_arr_usd: 5_000_000, max_arr_usd: 50_000_000 },
          confidence: 0.5,
          rationale: 'Initial',
          evidence: [],
        },
      ],
      personas: [
        {
          value: { role_label: 'VP Sales', titles: ['VP of Sales'], seniority: 'vp' as const },
          confidence: 0.5,
          rationale: 'Initial',
          evidence: [],
        },
      ],
      trigger_events: [
        {
          value: { type: 'exec_hire' as const, description: 'New CRO', weight: 0.8 },
          confidence: 0.5,
          rationale: 'Initial',
          evidence: [],
        },
      ],
      geography: [
        {
          value: { region: 'NA', countries: ['US'] },
          confidence: 0.5,
          rationale: 'Initial',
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
    expect(v1).toBeDefined();
    if (!v1) return;

    const v2Res = await updateIcpVersionAsNewVersion({
      orgId: testOrgId,
      icpVersionId: v1.id,
      fields: {
        ...baseFields,
        industries: [
          ...baseFields.industries,
          {
            value: {
              name: 'Custom Computer Programming Services',
              naics_code: '541511',
              sic_code: '7371',
            },
            confidence: 0,
            rationale: 'User added',
            evidence: [],
          },
        ],
      },
      editedPaths: ['industries'],
    });
    expect(v2Res.ok).toBe(true);
    if (v2Res.ok) {
      expect(v2Res.value.version).toBe(2);
      expect(v2Res.value.fields.industries).toHaveLength(2);
    }

    const badRes = await updateIcpVersionAsNewVersion({
      orgId: testOrgId,
      icpVersionId: v1.id,
      fields: {
        ...baseFields,
        industries: [
          {
            value: { name: 'Invalid', naics_code: '000000', sic_code: '7372' },
            confidence: 0,
            rationale: 'Bad',
            evidence: [],
          },
        ],
      },
    });
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.error.code).toBe('VALIDATION');
    }

    const listed = await listIcpVersions(testOrgId, active.value.productId);
    expect(listed.ok).toBe(true);
    if (listed.ok) {
      expect(listed.value).toHaveLength(2);
    }
  });
});
