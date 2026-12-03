import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getTableName, isTable } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeDb, getDb } from '@/lib/db/client';
import { computeMigrationChecksum, verifyMigrationChecksum } from '@/lib/db/migrations-util';
import * as schema from '@/lib/db/schema';
import { AppError } from '@/lib/errors';

const EXPECTED_TABLES = [
  'organizations',
  'org_members',
  'founder_profile',
  'products',
  'intake',
  'intake_messages',
  'icp_versions',
  'expansion_segments',
  'sources',
  'source_chunks',
  'companies',
  'people',
  'person_history',
  'leads',
  'lead_citations',
  'signals',
  'competitors',
  'competitor_claims',
  'competitor_pricing',
  'company_uses_competitor',
  'enrichment_results',
  'templates',
  'value_props',
  'sequences',
  'outreach_messages',
  'approvals',
  'email_events',
  'suppression_list',
  'pipeline_events',
  'audit_log',
  'jobs',
  'agent_events',
  'provider_quota',
  'api_cache',
  'usage_events',
  'credit_wallet',
  'cost_ledger',
  'agent_runs',
  'agent_messages',
  'agent_approvals',
  'saved_views',
] as const;

describe('Drizzle schema and SQL migrations', () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    await closeDb();
  });

  it('exports all 41 tables from @/lib/db/schema with exact SQL names', () => {
    const exportedNames = new Set<string>();
    for (const value of Object.values(schema)) {
      if (isTable(value)) {
        exportedNames.add(getTableName(value));
      }
    }

    for (const tableName of EXPECTED_TABLES) {
      expect(exportedNames.has(tableName), `Missing Drizzle table ${tableName}`).toBe(true);
    }
    expect(exportedNames.size).toBe(EXPECTED_TABLES.length);
  });

  it('defines all 41 tables, hitl_gate, required indexes, and RLS in db/migrations/0001..0004', () => {
    const migrationsDir = resolve(process.cwd(), 'db', 'migrations');
    const files = [
      '0001_extensions_and_core.sql',
      '0002_leads_signals_competitors_enrichment.sql',
      '0003_outreach_pipeline_infra_billing_agents.sql',
      '0004_indexes_and_rls.sql',
      '0005_integrity_triggers.sql',
    ];
    const combinedSql = files.map((f) => readFileSync(resolve(migrationsDir, f), 'utf8')).join('\n');

    for (const tableName of EXPECTED_TABLES) {
      expect(combinedSql).toContain(`create table ${tableName}`);
    }
    expect(combinedSql).toContain('constraint hitl_gate check');
    expect(combinedSql).toContain('using hnsw (embedding vector_cosine_ops)');
    expect(combinedSql).toContain('idx_leads_org_stage');
    expect(combinedSql).toContain('idx_leads_org_tier_score');
    expect(combinedSql).toContain('idx_lead_citations_lead');
    expect(combinedSql).toContain('idx_signals_company_detected');
    expect(combinedSql).toContain('idx_outreach_messages_org_status');
    expect(combinedSql).toContain('idx_pipeline_events_lead_created');
    expect(combinedSql).toContain('idx_audit_log_org_ts');
    expect(combinedSql).toContain('idx_usage_events_org_synced');
    expect(combinedSql).toContain('idx_agent_events_org_run_id');
    expect(combinedSql).toContain('enable row level security');
    expect(combinedSql).toContain('enforce_lead_has_verified_citation');
    expect(combinedSql).toContain('audit_log_immutable');
    expect(combinedSql).toContain('enforce_suppression_list');
  });

  it('rejects modified applied migration checksums (negative append-only test)', () => {
    const original = computeMigrationChecksum('create table example (id uuid);');
    const modified = computeMigrationChecksum('create table example (id uuid, extra text);');

    expect(() =>
      verifyMigrationChecksum('0001_extensions_and_core.sql', original, modified),
    ).toThrowError(AppError);
  });

  it('throws AppError(NOT_CONFIGURED) when getDb() is called without DATABASE_URL (negative test)', () => {
    vi.stubEnv('DATABASE_URL', '');
    expect(() => getDb()).toThrowError(AppError);

    try {
      getDb();
    } catch (caught) {
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('NOT_CONFIGURED');
    }
  });
});
