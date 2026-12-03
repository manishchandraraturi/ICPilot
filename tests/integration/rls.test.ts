import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestPool, seedValidLeadContext, withRolledBackTx } from './db-test-helper';

describe('Postgres cross-tenant RLS isolation (NOSUPERUSER NOBYPASSRLS)', () => {
  let pool: Pool;
  const userA = randomUUID();
  const userB = randomUUID();

  beforeAll(async () => {
    pool = createTestPool();
    await pool.query(`
      do $$
      begin
        if not exists (select 1 from pg_roles where rolname = 'icpilot_rls_tester') then
          create role icpilot_rls_tester nosuperuser nobypassrls nocreatedb nocreaterole;
        end if;
      end $$;
      grant usage on schema public, auth to icpilot_rls_tester;
      grant select, insert, update, delete on all tables in schema public to icpilot_rls_tester;
      revoke insert, update, delete on audit_log, agent_events from icpilot_rls_tester;
    `);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('isolates reads/writes between Org A and Org B and enforces select-only audit_log/agent_events', async () => {
    const suffix = randomUUID().slice(0, 8);
    const orgA = await seedValidLeadContext(pool, `rls-a-${suffix}`);
    const orgB = await seedValidLeadContext(pool, `rls-b-${suffix}`);

    await pool.query(`insert into org_members (org_id, user_id, role) values ($1, $2, 'admin')`, [
      orgA.orgId,
      userA,
    ]);
    await pool.query(`insert into org_members (org_id, user_id, role) values ($1, $2, 'admin')`, [
      orgB.orgId,
      userB,
    ]);

    await pool.query(
      `insert into audit_log (org_id, actor_type, action, entity) values ($1, 'ai', 'matched', 'lead'), ($2, 'ai', 'matched', 'lead')`,
      [orgA.orgId, orgB.orgId],
    );
    await pool.query(
      `insert into agent_events (org_id, type, message) values ($1, 'reason', 'Org A event'), ($2, 'reason', 'Org B event')`,
      [orgA.orgId, orgB.orgId],
    );

    await withRolledBackTx(pool, async (client) => {
      await client.query(`set local role icpilot_rls_tester`);
      await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userA]);

      // Positive: User A sees Org A rows
      const ownProducts = await client.query<{ id: string }>(
        `select id from products where org_id = $1`,
        [orgA.orgId],
      );
      expect(ownProducts.rows).toHaveLength(1);

      const ownLeads = await client.query<{ id: string }>(
        `select id from leads where org_id = $1`,
        [orgA.orgId],
      );
      expect(ownLeads.rows).toHaveLength(1);

      // NEGATIVE 1: User A sees 0 rows from Org B
      const orgBProducts = await client.query(`select id from products where org_id = $1`, [
        orgB.orgId,
      ]);
      expect(orgBProducts.rows).toHaveLength(0);

      const orgBLeads = await client.query(`select id from leads where org_id = $1`, [orgB.orgId]);
      expect(orgBLeads.rows).toHaveLength(0);

      const orgBAudit = await client.query(`select id from audit_log where org_id = $1`, [
        orgB.orgId,
      ]);
      expect(orgBAudit.rows).toHaveLength(0);

      const orgBEvents = await client.query(`select id from agent_events where org_id = $1`, [
        orgB.orgId,
      ]);
      expect(orgBEvents.rows).toHaveLength(0);
    });

    // NEGATIVE 2: User A cannot insert into Org B
    await withRolledBackTx(pool, async (client) => {
      await client.query(`set local role icpilot_rls_tester`);
      await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userA]);
      await expect(
        client.query(`insert into products (org_id, name) values ($1, 'Cross-tenant')`, [
          orgB.orgId,
        ]),
      ).rejects.toThrow(/row-level security/);
    });

    // NEGATIVE 3a: Regular org member cannot insert into audit_log
    await withRolledBackTx(pool, async (client) => {
      await client.query(`set local role icpilot_rls_tester`);
      await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userA]);
      await expect(
        client.query(
          `insert into audit_log (org_id, actor_type, action, entity) values ($1, 'rep', 'hack', 'lead')`,
          [orgA.orgId],
        ),
      ).rejects.toThrow(/permission denied|row-level security/);
    });

    // NEGATIVE 3b: Regular org member cannot insert into agent_events
    await withRolledBackTx(pool, async (client) => {
      await client.query(`set local role icpilot_rls_tester`);
      await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userA]);
      await expect(
        client.query(
          `insert into agent_events (org_id, type, message) values ($1, 'reason', 'Injected')`,
          [orgA.orgId],
        ),
      ).rejects.toThrow(/permission denied|row-level security/);
    });

    // NEGATIVE 4: Unauthenticated (no auth.uid()) sees 0 rows
    await withRolledBackTx(pool, async (client) => {
      await client.query(`set local role icpilot_rls_tester`);
      const unauthLeads = await client.query(`select id from leads`);
      expect(unauthLeads.rows).toHaveLength(0);
    });
  });
});
