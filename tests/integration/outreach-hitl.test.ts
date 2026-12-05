import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  companies,
  icpVersions,
  leads,
  organizations,
  outreachMessages,
  products,
  sequences,
} from '@/lib/db/schema';
import {
  assertMessageApprovedForDispatch,
  computeOutreachBodyHash,
  editOutreachDraftBody,
  reviewOutreachMessage,
} from '@/lib/outreach';

describe('P12 HITL gate & post-approval edit invalidation (live Postgres)', () => {
  let testOrgId: string;
  let messageId: string;
  const userId = '00000000-0000-0000-0000-000000000001';

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    const db = getDb();

    const [org] = await db
      .insert(organizations)
      .values({ name: `Outreach HITL Org ${Date.now()}` })
      .returning();
    if (!org) throw new Error('Failed to create org');
    testOrgId = org.id;

    const [prod] = await db
      .insert(products)
      .values({ orgId: testOrgId, name: 'ICPilot' })
      .returning();
    if (!prod) throw new Error('Failed to create product');

    const [icp] = await db
      .insert(icpVersions)
      .values({ orgId: testOrgId, productId: prod.id, version: 1, status: 'approved', fields: {} })
      .returning();
    if (!icp) throw new Error('Failed to create icp');

    const [comp] = await db
      .insert(companies)
      .values({ orgId: testOrgId, name: 'GateCo', domain: 'gate.example' })
      .returning();
    if (!comp) throw new Error('Failed to create company');

    const [lead] = await db
      .insert(leads)
      .values({
        orgId: testOrgId,
        productId: prod.id,
        icpVersionId: icp.id,
        companyId: comp.id,
        stage: 'qualified',
        excluded: false,
        isDemo: false,
      })
      .returning();
    if (!lead) throw new Error('Failed to create lead');

    const [seq] = await db
      .insert(sequences)
      .values({ orgId: testOrgId, leadId: lead.id, status: 'active' })
      .returning();
    if (!seq) throw new Error('Failed to create sequence');

    const body = 'Saw your Series B funding. Worth a quick 15-minute chat?';
    const [msg] = await db
      .insert(outreachMessages)
      .values({
        orgId: testOrgId,
        sequenceId: seq.id,
        leadId: lead.id,
        step: 1,
        channel: 'email',
        variantId: 'sig_intro_v1:email:vp_core',
        subject: 'Series B at GateCo',
        body,
        bodyHash: computeOutreachBodyHash('Series B at GateCo', body),
        signalIds: [],
        status: 'needs_review',
        riskFlags: [],
      })
      .returning();
    if (!msg) throw new Error('Failed to create outreach message');
    messageId = msg.id;
  });

  afterAll(async () => {
    if (testOrgId) {
      const db = getDb();
      await db.delete(organizations).where(eq(organizations.id, testOrgId));
    }
  });

  it('enforces app gate, DB hitl_gate, and post-approval edit invalidation', async () => {
    const gateFail = await assertMessageApprovedForDispatch(testOrgId, messageId);
    expect(gateFail.ok).toBe(false);

    const db = getDb();
    await expect(
      db.execute(sql`UPDATE outreach_messages SET status = 'queued' WHERE id = ${messageId}`),
    ).rejects.toThrow();

    const approved = await reviewOutreachMessage({
      orgId: testOrgId,
      messageId,
      userId,
      action: 'approve',
    });
    expect(approved.ok).toBe(true);

    const edited = await editOutreachDraftBody({
      orgId: testOrgId,
      messageId,
      userId,
      body: 'Updated body after approval. Worth a quick chat?',
    });
    expect(edited.ok).toBe(true);
    if (edited.ok) {
      expect(edited.value.status).toBe('needs_review');
    }

    const [row] = await db
      .select()
      .from(outreachMessages)
      .where(eq(outreachMessages.id, messageId));
    expect(row?.status).toBe('needs_review');
    expect(row?.approvedBy).toBeNull();
    expect(row?.approvedAt).toBeNull();
  });
});
