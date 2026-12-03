import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../src/lib/db/schema';
import { seedDemoDataset } from '../src/lib/demo/seed-loader';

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
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
    result[key] = val;
  }
  return result;
}

async function main(): Promise<void> {
  const useTestDb = process.argv.includes('--test');
  const envKey = useTestDb ? 'DATABASE_URL_TEST' : 'DATABASE_URL';
  const localEnv = loadDotEnvLocal(process.cwd());
  const connectionString = process.env[envKey] ?? localEnv[envKey];

  if (!connectionString || connectionString.trim().length === 0) {
    console.error(`Missing required environment variable: ${envKey}`);
    process.exit(1);
  }

  const pool = new Pool({ connectionString });
  try {
    const db = drizzle(pool, { schema });
    const res = await seedDemoDataset(db);
    if (!res.ok) {
      console.error(`Demo seed failed: ${res.error.message}`);
      process.exit(1);
    }
    console.log(
      `Seeded demo dataset: orgId=${res.value.orgId}, productId=${res.value.productId}, sources=${res.value.sourcesCount}, leads=${res.value.leadsCount}`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : 'Seed failed');
  process.exit(1);
});
