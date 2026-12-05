import { eq, and } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { competitors, signals } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { syncSignalToGraph } from '@/lib/graph/domain-sync';
import { err, ok, type Result } from '@/lib/result';
import { extractSignalsFromSource, type VerifiedExtractedSignal } from './extractor';

export interface IngestSignalsInput {
  orgId: string;
  companyId: string;
  companyName: string;
  sourceId: string;
  sourceUrl: string;
  rawText: string;
  runId?: string;
}

export interface IngestSignalsResult {
  insertedCount: number;
  droppedCount: number;
  usesEdgesSynced: number;
  signals: Array<{ id: string; type: string; title: string }>;
}

/**
 * Extracts, citation-verifies, persists, and graph-syncs signals for a company source.
 */
export async function ingestSignalsForCompany(
  input: IngestSignalsInput,
): Promise<Result<IngestSignalsResult, AppError>> {
  const extractedRes = await extractSignalsFromSource({
    orgId: input.orgId,
    companyName: input.companyName,
    sourceUrl: input.sourceUrl,
    rawText: input.rawText,
    runId: input.runId,
  });

  if (!extractedRes.ok) {
    return err(extractedRes.error);
  }

  const db = getDb();
  const orgCompetitors = await db
    .select({ id: competitors.id, name: competitors.name, category: competitors.category })
    .from(competitors)
    .where(eq(competitors.orgId, input.orgId));

  const inserted: Array<{ id: string; type: string; title: string }> = [];
  let usesEdgesSynced = 0;

  for (const sig of extractedRes.value.signals) {
    const existing = await db
      .select({ id: signals.id })
      .from(signals)
      .where(
        and(
          eq(signals.orgId, input.orgId),
          eq(signals.companyId, input.companyId),
          eq(signals.sourceId, input.sourceId),
          eq(signals.title, sig.title),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      continue;
    }

    const [row] = await db
      .insert(signals)
      .values({
        orgId: input.orgId,
        companyId: input.companyId,
        type: sig.type,
        title: sig.title,
        detail: sig.detail,
        strength: sig.strength.toFixed(2),
        sourceId: input.sourceId,
        quote: sig.quote,
      })
      .returning({
        id: signals.id,
        type: signals.type,
        title: signals.title,
        detectedAt: signals.detectedAt,
      });

    if (!row) continue;
    inserted.push({ id: row.id, type: row.type, title: row.title });

    const matchedCompetitor = matchCompetitor(sig, orgCompetitors);
    const syncRes = await syncSignalToGraph({
      orgId: input.orgId,
      company: { id: input.companyId, name: input.companyName },
      signal: {
        id: row.id,
        type: row.type,
        title: row.title,
        sourceUrl: input.sourceUrl,
        strength: sig.strength,
        detectedAt: row.detectedAt.toISOString(),
      },
      competitor: matchedCompetitor
        ? {
            id: matchedCompetitor.id,
            name: matchedCompetitor.name,
            category: matchedCompetitor.category,
            sourceUrl: input.sourceUrl,
            quote: sig.quote,
          }
        : null,
    });

    if (syncRes.ok && syncRes.value.usesSynced) {
      usesEdgesSynced += 1;
    }
  }

  if (inserted.length > 0) {
    await emitAgentEvent({
      orgId: input.orgId,
      runId: input.runId,
      type: 'graph',
      message: `Ingested ${inserted.length} verified signal(s) for ${input.companyName}`,
      data: {
        companyId: input.companyId,
        sourceId: input.sourceId,
        insertedCount: inserted.length,
        droppedCount: extractedRes.value.droppedCount,
        usesEdgesSynced,
      },
    });
  }

  return ok({
    insertedCount: inserted.length,
    droppedCount: extractedRes.value.droppedCount,
    usesEdgesSynced,
    signals: inserted,
  });
}

function matchCompetitor(
  sig: VerifiedExtractedSignal,
  orgCompetitors: Array<{ id: string; name: string; category: string }>,
) {
  if (!sig.competitorName) return null;
  const target = sig.competitorName.trim().toLowerCase();
  return orgCompetitors.find((c) => c.name.trim().toLowerCase() === target) ?? null;
}
