import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { sources } from '@/lib/db/schema/intake-icp';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { err, ok, type Result } from '@/lib/result';
import { createScraper } from './fetcher';
import type { Scraper, SourceType } from './types';

export interface PersistedSourceRecord {
  id: string;
  orgId: string;
  url: string;
  title: string | null;
  sourceType: SourceType;
  text: string;
  contentHash: string;
  fetchedAt: string;
  isDemo: boolean;
}

function toPersistedSource(row: typeof sources.$inferSelect): PersistedSourceRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    url: row.url,
    title: row.title,
    sourceType: row.sourceType as SourceType,
    text: row.text,
    contentHash: row.contentHash,
    fetchedAt: (row.fetchedAt ?? new Date()).toISOString(),
    isDemo: row.isDemo,
  };
}

export async function ingestPublicUrl(args: {
  orgId: string;
  runId?: string;
  url: string;
  scraper?: Scraper;
}): Promise<Result<PersistedSourceRecord, AppError>> {
  const scraper = args.scraper ?? createScraper();
  const fetched = await scraper.fetchPage(args.url);
  if (!fetched.ok) return fetched;

  const page = fetched.value;
  const db = getDb();

  await db
    .insert(sources)
    .values({
      orgId: args.orgId,
      url: page.url,
      title: page.title || null,
      sourceType: page.sourceType,
      text: page.text,
      contentHash: page.contentHash,
      fetchedAt: new Date(page.fetchedAt),
      isDemo: false,
    })
    .onConflictDoNothing({
      target: [sources.orgId, sources.url, sources.contentHash],
    });

  const [row] = await db
    .select()
    .from(sources)
    .where(
      and(
        eq(sources.orgId, args.orgId),
        eq(sources.url, page.url),
        eq(sources.contentHash, page.contentHash),
      ),
    )
    .limit(1);

  if (!row) {
    return err(new AppError('INTERNAL', 'Failed to persist scraped source'));
  }

  await emitAgentEvent({
    orgId: args.orgId,
    runId: args.runId ?? null,
    type: 'fetch',
    message: `Fetched ${page.sourceType}: ${page.title || page.url}`,
    data: {
      sourceId: row.id,
      url: row.url,
      sourceType: row.sourceType,
      contentHash: row.contentHash,
    },
  });

  return ok(toPersistedSource(row));
}
