import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { apiCache } from '@/lib/db/schema/infra-billing-agents';

export const CACHE_TTL_MS = {
  search: 7 * 24 * 60 * 60 * 1000,
  enrichment: 30 * 24 * 60 * 60 * 1000,
  embedding: 30 * 24 * 60 * 60 * 1000,
} as const;

export function buildCacheKey(provider: string, normalizedQuery: string): string {
  const cleanProvider = provider.trim().toLowerCase();
  const cleanQuery = normalizedQuery.trim().replace(/\s+/g, ' ').toLowerCase();
  return createHash('sha256').update(`${cleanProvider}:${cleanQuery}`).digest('hex');
}

export async function getCachedJson<T>(key: string, orgId?: string): Promise<T | null> {
  const db = getDb();
  const condition = orgId ? and(eq(apiCache.key, key), eq(apiCache.orgId, orgId)) : eq(apiCache.key, key);
  const rows = await db.select().from(apiCache).where(condition).limit(1);
  const row = rows[0];
  if (!row) return null;

  if (row.expiresAt.getTime() <= Date.now()) {
    await db.delete(apiCache).where(eq(apiCache.key, key));
    return null;
  }

  return row.value as T;
}

export async function setCachedJson(args: {
  key: string;
  orgId?: string;
  value: unknown;
  ttlMs: number;
}): Promise<void> {
  const db = getDb();
  const expiresAt = new Date(Date.now() + args.ttlMs);
  await db
    .insert(apiCache)
    .values({
      key: args.key,
      orgId: args.orgId ?? null,
      value: args.value,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: apiCache.key,
      set: {
        orgId: args.orgId ?? null,
        value: args.value,
        expiresAt,
      },
    });
}
