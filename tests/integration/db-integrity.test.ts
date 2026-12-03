import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestPool, seedValidLeadContext } from './db-test-helper';

describe('Postgres integrity rules (schema.md §4)', () => {
  let pool: Pool;

  beforeAll(() => {
    pool = createTestPool();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('enforces verified citation on leads (positive + negative cases + cascade delete)', async () => {
    const suffix = randomUUID().slice(0, 8);
    const ctx = await seedValidLeadContext(pool, `cit-${suffix}`);

    // NEGATIVE 1a: lead without any citation fails on commit
    const c1 = await pool.connect();
    try {
      await c1.query('begin');
      const comp2 = await c1.query<{ id: string }>(
        `insert into companies (org_id, name, domain) values ($1, 'NoCit Co', $2) returning id`,
        [ctx.orgId, `nocit-${suffix}.example`],
      );
      await c1.query(
        `insert into leads (org_id, product_id, icp_version_id, company_id) values ($1, $2, $3, $4)`,
        [ctx.orgId, ctx.productId, ctx.icpVersionId, comp2.rows[0]!.id],
      );
      await expect(c1.query('commit')).rejects.toThrow(/requires at least one verified citation/);
      await c1.query('rollback');
    } finally {
      c1.release();
    }

    // NEGATIVE 1b: lead with only unverified citation fails on commit
    const c2 = await pool.connect();
    try {
      await c2.query('begin');
      const comp3 = await c2.query<{ id: string }>(
        `insert into companies (org_id, name, domain) values ($1, 'Unver Co', $2) returning id`,
        [ctx.orgId, `unver-${suffix}.example`],
      );
      const lead3 = await c2.query<{ id: string }>(
        `insert into leads (org_id, product_id, icp_version_id, company_id) values ($1, $2, $3, $4) returning id`,
        [ctx.orgId, ctx.productId, ctx.icpVersionId, comp3.rows[0]!.id],
      );
      await c2.query(
        `insert into lead_citations (org_id, lead_id, subject, source_id, url, quote, verified)
         values ($1, $2, 'company', $3, 'https://unver.example', 'Unverified quote text.', false)`,
        [ctx.orgId, lead3.rows[0]!.id, ctx.sourceId],
      );
      await expect(c2.query('commit')).rejects.toThrow(/requires at least one verified citation/);
      await c2.query('rollback');
    } finally {
      c2.release();
    }

    // NEGATIVE 1c: updating the last verified citation to verified=false fails on commit
    const c3 = await pool.connect();
    try {
      await c3.query('begin');
      await c3.query(`update lead_citations set verified = false where id = $1`, [ctx.citationId]);
      await expect(c3.query('commit')).rejects.toThrow(/cannot lose its last verified citation/);
      await c3.query('rollback');
    } finally {
      c3.release();
    }

    // Positive: deleting the parent lead cascades cleanly without false trigger failure
    await expect(pool.query(`delete from leads where id = $1`, [ctx.leadId])).resolves.toBeDefined();
  });

  it('enforces outreach_messages.hitl_gate on unapproved queue & post-approval edits', async () => {
    const suffix = randomUUID().slice(0, 8);
    const ctx = await seedValidLeadContext(pool, `hitl-${suffix}`);

    const seqRes = await pool.query<{ id: string }>(
      `insert into sequences (org_id, lead_id, person_id) values ($1, $2, $3) returning id`,
      [ctx.orgId, ctx.leadId, ctx.personId],
    );
    const msgRes = await pool.query<{ id: string; body_hash: string }>(
      `insert into outreach_messages (org_id, sequence_id, lead_id, step, channel, variant_id, subject, body, status)
       values ($1, $2, $3, 1, 'email', 't1:email:vp1', 'Hello', 'Initial outreach body.', 'needs_review')
       returning id, body_hash`,
      [ctx.orgId, seqRes.rows[0]!.id, ctx.leadId],
    );
    const msgId = msgRes.rows[0]!.id;
    const bodyHash = msgRes.rows[0]!.body_hash;

    // NEGATIVE 2a: direct SQL update to queued without approval fails
    await expect(
      pool.query(`update outreach_messages set status = 'queued' where id = $1`, [msgId]),
    ).rejects.toThrow(/hitl_gate/);

    // Positive: approving with matching body_hash then queuing succeeds
    const approverId = randomUUID();
    await pool.query(
      `update outreach_messages set status = 'approved', approved_by = $1, approved_hash = $2, approved_at = now() where id = $3`,
      [approverId, bodyHash, msgId],
    );
    await expect(
      pool.query(`update outreach_messages set status = 'queued' where id = $1`, [msgId]),
    ).resolves.toBeDefined();

    // NEGATIVE 2b: editing body on approved/queued message without resetting status fails hitl_gate
    await expect(
      pool.query(`update outreach_messages set body = 'Tampered body text.' where id = $1`, [msgId]),
    ).rejects.toThrow(/hitl_gate/);
  });

  it('enforces audit_log immutability against UPDATE and DELETE', async () => {
    const orgId = randomUUID();
    const inserted = await pool.query<{ id: number }>(
      `insert into audit_log (org_id, actor_type, action, entity) values ($1, 'system', 'created', 'lead') returning id`,
      [orgId],
    );
    const logId = inserted.rows[0]!.id;

    await expect(
      pool.query(`update audit_log set action = 'tampered' where id = $1`, [logId]),
    ).rejects.toThrow(/audit_log is append-only/);

    await expect(
      pool.query(`delete from audit_log where id = $1`, [logId]),
    ).rejects.toThrow(/audit_log is append-only/);
  });

  it('blocks suppressed email recipients case-insensitively from reaching queued', async () => {
    const suffix = randomUUID().slice(0, 8);
    const blockedCtx = await seedValidLeadContext(pool, `sup-a-${suffix}`);
    const allowedCtx = await seedValidLeadContext(pool, `sup-b-${suffix}`);

    await pool.query(
      `insert into enrichment_results (org_id, lead_id, person_id, provider, field, value, status)
       values ($1, $2, $3, 'hunter', 'email', 'blocked@acme.example', 'verified')`,
      [blockedCtx.orgId, blockedCtx.leadId, blockedCtx.personId],
    );
    await pool.query(
      `insert into suppression_list (org_id, email, reason) values ($1, 'BLOCKED@acme.example', 'unsubscribed')`,
      [blockedCtx.orgId],
    );

    const approverId = randomUUID();
    const blockedSeq = await pool.query<{ id: string }>(
      `insert into sequences (org_id, lead_id, person_id) values ($1, $2, $3) returning id`,
      [blockedCtx.orgId, blockedCtx.leadId, blockedCtx.personId],
    );
    const blockedMsg = await pool.query<{ id: string; body_hash: string }>(
      `insert into outreach_messages (org_id, sequence_id, lead_id, step, channel, variant_id, subject, body, status)
       values ($1, $2, $3, 1, 'email', 't1:email:vp1', 'Hi', 'Body text', 'needs_review') returning id, body_hash`,
      [blockedCtx.orgId, blockedSeq.rows[0]!.id, blockedCtx.leadId],
    );
    await pool.query(
      `update outreach_messages set status = 'approved', approved_by = $1, approved_hash = $2 where id = $3`,
      [approverId, blockedMsg.rows[0]!.body_hash, blockedMsg.rows[0]!.id],
    );

    // NEGATIVE 4a: queuing approved message for suppressed recipient fails
    await expect(
      pool.query(`update outreach_messages set status = 'queued' where id = $1`, [
        blockedMsg.rows[0]!.id,
      ]),
    ).rejects.toThrow(/suppressed recipient/);

    // Positive: non-suppressed recipient queues cleanly
    const allowedSeq = await pool.query<{ id: string }>(
      `insert into sequences (org_id, lead_id, person_id) values ($1, $2, $3) returning id`,
      [allowedCtx.orgId, allowedCtx.leadId, allowedCtx.personId],
    );
    const allowedMsg = await pool.query<{ id: string; body_hash: string }>(
      `insert into outreach_messages (org_id, sequence_id, lead_id, step, channel, variant_id, subject, body, status)
       values ($1, $2, $3, 1, 'email', 't1:email:vp1', 'Hi', 'Body text', 'needs_review') returning id, body_hash`,
      [allowedCtx.orgId, allowedSeq.rows[0]!.id, allowedCtx.leadId],
    );
    await pool.query(
      `update outreach_messages set status = 'approved', approved_by = $1, approved_hash = $2 where id = $3`,
      [approverId, allowedMsg.rows[0]!.body_hash, allowedMsg.rows[0]!.id],
    );
    await expect(
      pool.query(`update outreach_messages set status = 'queued' where id = $1`, [
        allowedMsg.rows[0]!.id,
      ]),
    ).resolves.toBeDefined();
  });
});
