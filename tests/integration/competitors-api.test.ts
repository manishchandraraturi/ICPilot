import { beforeAll, describe, expect, it } from 'vitest';
import { listCompetitorsForOrg, startCompetitorRun } from '@/lib/competitors';
import { getDb } from '@/lib/db/client';
import { competitors, organizations } from '@/lib/db/schema';
import { getOrCreateActiveIntake, saveIntakeForm } from '@/lib/intake/service';

describe('P8/8c competitors API & run launcher integration (live Postgres)', () => {
  beforeAll(() => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
  });

  it('NEGATIVE: rejects empty intake in startCompetitorRun and isolates demo competitors in listCompetitorsForOrg', async () => {
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: 'P8c Competitors API Org' })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to insert org');

    const emptyIntake = await getOrCreateActiveIntake(org.id);
    if (!emptyIntake.ok) throw new Error('Failed to create intake');

    // NEGATIVE: empty intake cannot start competitor scan
    const failRes = await startCompetitorRun({ orgId: org.id });
    expect(failRes.ok).toBe(false);
    if (!failRes.ok) {
      expect(failRes.error.code).toBe('VALIDATION');
    }

    await saveIntakeForm({
      orgId: org.id,
      productId: emptyIntake.value.productId,
      data: {
        ...emptyIntake.value.data,
        product_name: 'SignalFlow AI',
        one_liner: 'AI revenue intelligence',
      },
    });

    await db.insert(competitors).values([
      {
        orgId: org.id,
        productId: emptyIntake.value.productId,
        name: 'Real Competitor',
        domain: 'real.example',
        category: 'direct',
        isDemo: false,
      },
      {
        orgId: org.id,
        productId: emptyIntake.value.productId,
        name: 'Demo Competitor',
        domain: 'demo.example',
        category: 'indirect',
        isDemo: true,
      },
    ]);

    const defaultRes = await listCompetitorsForOrg({ orgId: org.id });
    expect(defaultRes.ok).toBe(true);
    if (defaultRes.ok) {
      expect(defaultRes.value.competitors).toHaveLength(1);
      expect(defaultRes.value.competitors[0]?.name).toBe('Real Competitor');
    }

    const withDemoRes = await listCompetitorsForOrg({ orgId: org.id, includeDemo: true });
    expect(withDemoRes.ok).toBe(true);
    if (withDemoRes.ok) {
      expect(withDemoRes.value.competitors).toHaveLength(2);
    }
  });
});
