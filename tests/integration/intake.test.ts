import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { organizations } from '@/lib/db/schema/tenancy';
import { getOrCreateActiveIntake, intakeDataSchema, saveIntakeForm } from '@/lib/intake';

const testOrgId = randomUUID();

beforeAll(async () => {
  process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  const db = getDb();
  await db.insert(organizations).values({
    id: testOrgId,
    name: 'P4a Integration Org',
  });
});

afterAll(async () => {
  const db = getDb();
  await db.delete(organizations).where(eq(organizations.id, testOrgId));
});

describe('P4/4a Postgres integration: products + intake persistence', () => {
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

    const reloaded = await getOrCreateActiveIntake(testOrgId);
    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) {
      expect(reloaded.value.data.product_name).toBe('ICPilot Engine');
      expect(reloaded.value.completeness).toBe(1);
    }
  });
});
