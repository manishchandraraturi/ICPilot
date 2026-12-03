import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/lib/db/schema';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';

export type AppDb = NodePgDatabase<typeof schema>;

let poolInstance: Pool | null = null;
let dbInstance: AppDb | null = null;

/** Returns the shared pg Pool, throwing AppError('NOT_CONFIGURED') if DATABASE_URL is absent. */
export function getPool(): Pool {
  if (poolInstance) {
    return poolInstance;
  }
  const { DATABASE_URL } = getServerEnv();
  if (!DATABASE_URL) {
    throw new AppError('NOT_CONFIGURED', 'DATABASE_URL is not configured');
  }
  poolInstance = new Pool({ connectionString: DATABASE_URL });
  return poolInstance;
}

/** Returns the shared Drizzle database instance bound to all ICPilot schema tables. */
export function getDb(): AppDb {
  if (dbInstance) {
    return dbInstance;
  }
  dbInstance = drizzle(getPool(), { schema });
  return dbInstance;
}

/** Closes the active pg Pool and resets cached database handles. */
export async function closeDb(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
    dbInstance = null;
  }
}
