import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { sourceChunks } from '@/lib/db/schema/intake-icp';
import { AppError } from '@/lib/errors';
import { EMBED_DIM, createLlmClient, type LlmClient } from '@/lib/llm';
import { err, ok, type Result } from '@/lib/result';
import { ingestPublicUrl, type PersistedSourceRecord, type Scraper } from '@/lib/scrape';
import { chunkText } from './chunker';

export async function indexSourceChunks(args: {
  orgId: string;
  sourceId: string;
  text: string;
  llmClient?: LlmClient;
}): Promise<Result<{ sourceId: string; chunkCount: number }, AppError>> {
  const chunks = chunkText(args.text);
  if (chunks.length === 0) {
    return ok({ sourceId: args.sourceId, chunkCount: 0 });
  }

  const llm = args.llmClient ?? createLlmClient();
  const embeddings: number[][] = [];
  for (const chunk of chunks) {
    const embRes = await llm.embed({
      text: chunk.text,
      telemetry: {
        orgId: args.orgId,
        runId: args.sourceId,
        operation: 'rag_chunk_embed',
      },
    });
    if (!embRes.ok) return err(embRes.error);
    if (embRes.value.length !== EMBED_DIM) {
      return err(
        new AppError('UPSTREAM', `Expected ${EMBED_DIM}-dim embedding, got ${embRes.value.length}`),
      );
    }
    embeddings.push(embRes.value);
  }

  const db = getDb();
  await db.transaction(async (tx) => {
    await tx
      .delete(sourceChunks)
      .where(and(eq(sourceChunks.orgId, args.orgId), eq(sourceChunks.sourceId, args.sourceId)));

    await tx.insert(sourceChunks).values(
      chunks.map((chunk, idx) => ({
        orgId: args.orgId,
        sourceId: args.sourceId,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
        embedding: embeddings[idx]!,
      })),
    );
  });

  return ok({ sourceId: args.sourceId, chunkCount: chunks.length });
}

export async function ingestAndIndexUrl(args: {
  orgId: string;
  runId?: string;
  url: string;
  scraper?: Scraper;
  llmClient?: LlmClient;
}): Promise<Result<{ source: PersistedSourceRecord; chunkCount: number }, AppError>> {
  const ingested = await ingestPublicUrl({
    orgId: args.orgId,
    runId: args.runId,
    url: args.url,
    scraper: args.scraper,
  });
  if (!ingested.ok) return ingested;

  const indexed = await indexSourceChunks({
    orgId: args.orgId,
    sourceId: ingested.value.id,
    text: ingested.value.text,
    llmClient: args.llmClient,
  });
  if (!indexed.ok) return indexed;

  return ok({ source: ingested.value, chunkCount: indexed.value.chunkCount });
}
