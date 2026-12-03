import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool, type PoolClient } from 'pg';

const DEFAULT_TEST_DB_URL = 'postgres://postgres:postgres@localhost:54329/icpilot_test';

function loadTestDbUrl(): string {
  if (process.env.DATABASE_URL_TEST && process.env.DATABASE_URL_TEST.trim().length > 0) {
    return process.env.DATABASE_URL_TEST;
  }
  const localPath = resolve(process.cwd(), '.env.local');
  if (existsSync(localPath)) {
    for (const line of readFileSync(localPath, 'utf8').split(/\r?\n/)) {
      const match = /^DATABASE_URL_TEST=(.+)$/.exec(line.trim());
      if (match?.[1]) {
        return match[1].replace(/^['"]|['"]$/g, '').trim();
      }
    }
  }
  return DEFAULT_TEST_DB_URL;
}

/** Creates a pg Pool connected strictly to DATABASE_URL_TEST. */
export function createTestPool(): Pool {
  return new Pool({ connectionString: loadTestDbUrl() });
}

export interface SeededLeadContext {
  orgId: string;
  productId: string;
  icpVersionId: string;
  sourceId: string;
  companyId: string;
  personId: string;
  leadId: string;
  citationId: string;
}

/** Seeds a valid org, product, icp_version, source, company, person, lead, and verified citation. */
export async function seedValidLeadContext(
  pool: Pool,
  suffix: string,
): Promise<SeededLeadContext> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const orgRes = await client.query<{ id: string }>(
      `insert into organizations (name) values ($1) returning id`,
      [`Test Org ${suffix}`],
    );
    const orgId = orgRes.rows[0]!.id;

    const prodRes = await client.query<{ id: string }>(
      `insert into products (org_id, name) values ($1, $2) returning id`,
      [orgId, `Product ${suffix}`],
    );
    const productId = prodRes.rows[0]!.id;

    const icpRes = await client.query<{ id: string }>(
      `insert into icp_versions (org_id, product_id, version, fields) values ($1, $2, 1, '{}') returning id`,
      [orgId, productId],
    );
    const icpVersionId = icpRes.rows[0]!.id;

    const srcRes = await client.query<{ id: string }>(
      `insert into sources (org_id, url, source_type, text, content_hash)
       values ($1, $2, 'website', $3, $4) returning id`,
      [orgId, `https://acme-${suffix}.example/about`, 'Acme Corp hiring engineers.', `hash-${suffix}`],
    );
    const sourceId = srcRes.rows[0]!.id;

    const compRes = await client.query<{ id: string }>(
      `insert into companies (org_id, name, domain) values ($1, $2, $3) returning id`,
      [orgId, `Acme ${suffix}`, `acme-${suffix}.example`],
    );
    const companyId = compRes.rows[0]!.id;

    const personRes = await client.query<{ id: string }>(
      `insert into people (org_id, company_id, full_name, title) values ($1, $2, $3, $4) returning id`,
      [orgId, companyId, 'Alice Example', 'VP Engineering'],
    );
    const personId = personRes.rows[0]!.id;

    const leadRes = await client.query<{ id: string }>(
      `insert into leads (org_id, product_id, icp_version_id, company_id, primary_person_id)
       values ($1, $2, $3, $4, $5) returning id`,
      [orgId, productId, icpVersionId, companyId, personId],
    );
    const leadId = leadRes.rows[0]!.id;

    const citRes = await client.query<{ id: string }>(
      `insert into lead_citations (org_id, lead_id, subject, source_id, url, quote, verified)
       values ($1, $2, 'company', $3, $4, $5, true) returning id`,
      [orgId, leadId, sourceId, `https://acme-${suffix}.example/about`, 'Acme Corp hiring engineers.'],
    );
    const citationId = citRes.rows[0]!.id;

    await client.query('commit');
    return { orgId, productId, icpVersionId, sourceId, companyId, personId, leadId, citationId };
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}

/** Runs a callback inside a transaction that is always rolled back (ideal for RLS assertions). */
export async function withRolledBackTx<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    return await fn(client);
  } finally {
    await client.query('rollback');
    client.release();
  }
}
