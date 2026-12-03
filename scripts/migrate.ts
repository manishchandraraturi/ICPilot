import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { computeMigrationChecksum, verifyMigrationChecksum } from '../src/lib/db/migrations-util';

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed.replace(/\s+#.*$/, '').trim();
}

function loadDotEnvLocal(rootDir: string): Record<string, string> {
  const localPath = resolve(rootDir, '.env.local');
  if (!existsSync(localPath)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const rawLine of readFileSync(localPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const normalized = line.startsWith('export ') ? line.slice('export '.length).trim() : line;
    const eqIndex = normalized.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = normalized.slice(0, eqIndex).trim();
    result[key] = stripQuotes(normalized.slice(eqIndex + 1));
  }
  return result;
}

async function run(): Promise<void> {
  const rootDir = process.cwd();
  const useTestDb = process.argv.includes('--test');
  const envKey = useTestDb ? 'DATABASE_URL_TEST' : 'DATABASE_URL';
  const localEnv = loadDotEnvLocal(rootDir);
  const connectionString = process.env[envKey] ?? localEnv[envKey];

  if (!connectionString || connectionString.trim().length === 0) {
    console.error(`Missing required environment variable: ${envKey}`);
    process.exit(1);
  }

  const migrationsDir = resolve(rootDir, 'db', 'migrations');
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const pool = new Pool({ connectionString });
  try {
    await pool.query(`
      create table if not exists _icpilot_migrations (
        filename text primary key,
        checksum text not null,
        applied_at timestamptz not null default now()
      );
    `);

    const appliedRows = await pool.query<{ filename: string; checksum: string }>(
      'select filename, checksum from _icpilot_migrations',
    );
    const appliedMap = new Map(appliedRows.rows.map((r) => [r.filename, r.checksum]));

    for (const file of files) {
      const sql = readFileSync(resolve(migrationsDir, file), 'utf8');
      const checksum = computeMigrationChecksum(sql);
      const existingChecksum = appliedMap.get(file);

      if (existingChecksum !== undefined) {
        verifyMigrationChecksum(file, existingChecksum, checksum);
        console.log(`SKIP (already applied): ${file}`);
        continue;
      }

      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query(sql);
        await client.query(
          'insert into _icpilot_migrations (filename, checksum) values ($1, $2)',
          [file, checksum],
        );
        await client.query('commit');
        console.log(`APPLIED: ${file}`);
      } catch (err) {
        await client.query('rollback');
        throw err;
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}

run().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Migration failed';
  console.error(message);
  process.exit(1);
});
