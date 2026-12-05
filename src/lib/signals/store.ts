import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { competitors, signals } from '@/lib/db/schema';
import { verifyCitation } from '@/lib/discovery/citation-verifier';

function quoteMentionsCompany(quote: string, name: string): boolean {
  const needle = name.trim().toLowerCase();
  return needle.length > 0 && quote.toLowerCase().includes(needle);
}
import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { isNeo4jConfigured } from '@/lib/graph/neo4j';
import { upsertSignalNode, writeHasSignalEdge, writeUsesEdge } from '@/lib/graph/writers';
import { logger } from '@/lib/logger';
import { ok, type Result } from '@/lib/result';
import { reScoreLeadsForCompany } from '@/lib/scoring';
import type { SignalExtractionOutput } from './schema';
import type { PersistedSignalRecord, SignalType } from './types';

export interface SourceTextRecord {
  id: string;
  url: string;
  text: string;
  fetchedAt: string;
}

export interface VerifyAndPersistSignalsArgs {
  orgId: string;
  companyId: string;
  companyName: string;
  runId?: string;
  extraction: SignalExtractionOutput;
  sourcesByUrl: ReadonlyMap<string, SourceTextRecord>;
}

export interface VerifyAndPersistSignalsResult {
  savedSignals: PersistedSignalRecord[];
  rejectedSignalsCount: number;
  verifiedUsesEdges: Array<{
    competitorId: string;
    competitorName: string;
    sourceUrl: string;
    quote: string;
  }>;
  rejectedUsesCount: number;
}

/**
 * Pure-code citation verification, idempotent Postgres persistence, and
 * best-effort Neo4j graph sync for extracted signals and USES edges.
 */
export async function verifyAndPersistCompanySignals(
  args: VerifyAndPersistSignalsArgs,
): Promise<Result<VerifyAndPersistSignalsResult, AppError>> {
  const db = getDb();
  const savedSignals: PersistedSignalRecord[] = [];
  let rejectedSignalsCount = 0;

  for (const sig of args.extraction.signals) {
    const source = args.sourcesByUrl.get(sig.source_url);
    const citationOk =
      source !== undefined &&
      verifyCitation({
        quote: sig.quote,
        sourceText: source.text,
        url: source.url,
        fetchedAt: source.fetchedAt,
      }).verified &&
      quoteMentionsCompany(sig.quote, args.companyName);

    if (!citationOk || !source) {
      rejectedSignalsCount += 1;
      await emitAgentEvent({
        orgId: args.orgId,
        runId: args.runId,
        type: 'cite_reject',
        message: `Rejected unverified signal for ${args.companyName}: ${sig.title}`,
        data: { companyId: args.companyId, type: sig.type, sourceUrl: sig.source_url },
      });
      continue;
    }

    const existing = await db
      .select({ id: signals.id })
      .from(signals)
      .where(
        and(
          eq(signals.orgId, args.orgId),
          eq(signals.companyId, args.companyId),
          eq(signals.type, sig.type),
          eq(signals.quote, sig.quote),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      continue;
    }

    const detectedAt = sig.detected_at ? new Date(sig.detected_at) : new Date();
    const [inserted] = await db
      .insert(signals)
      .values({
        orgId: args.orgId,
        companyId: args.companyId,
        type: sig.type,
        title: sig.title,
        detail: sig.detail,
        sourceId: source.id,
        quote: sig.quote,
        strength: sig.strength.toFixed(2),
        detectedAt,
        isDemo: false,
      })
      .returning();

    if (!inserted) continue;

    savedSignals.push({
      id: inserted.id,
      orgId: inserted.orgId,
      companyId: inserted.companyId,
      type: inserted.type as SignalType,
      title: inserted.title,
      detail: inserted.detail,
      sourceId: inserted.sourceId,
      quote: inserted.quote ?? sig.quote,
      strength: Number(inserted.strength ?? sig.strength),
      detectedAt: inserted.detectedAt.toISOString(),
    });

    await emitAgentEvent({
      orgId: args.orgId,
      runId: args.runId,
      type: 'cite_ok',
      message: `Verified signal for ${args.companyName}: ${sig.title}`,
      data: { signalId: inserted.id, type: sig.type, sourceUrl: source.url },
    });
  }

  const orgCompetitors = await db
    .select({ id: competitors.id, name: competitors.name })
    .from(competitors)
    .where(and(eq(competitors.orgId, args.orgId), eq(competitors.isDemo, false)));

  const competitorByName = new Map(
    orgCompetitors.map((c) => [c.name.trim().toLowerCase(), c]),
  );

  const verifiedUsesEdges: VerifyAndPersistSignalsResult['verifiedUsesEdges'] = [];
  let rejectedUsesCount = 0;

  for (const usage of args.extraction.competitor_usages) {
    const source = args.sourcesByUrl.get(usage.source_url);
    const matched = competitorByName.get(usage.competitor_name.trim().toLowerCase());
    const valid =
      source !== undefined &&
      matched !== undefined &&
      verifyCitation({
        quote: usage.quote,
        sourceText: source.text,
        url: source.url,
        fetchedAt: source.fetchedAt,
      }).verified &&
      quoteMentionsCompany(usage.quote, args.companyName) &&
      quoteMentionsCompany(usage.quote, usage.competitor_name);

    if (!valid || !source || !matched) {
      rejectedUsesCount += 1;
      await emitAgentEvent({
        orgId: args.orgId,
        runId: args.runId,
        type: 'cite_reject',
        message: `Rejected unverified USES claim for ${args.companyName} -> ${usage.competitor_name}`,
        data: { companyId: args.companyId, competitorName: usage.competitor_name },
      });
      continue;
    }

    verifiedUsesEdges.push({
      competitorId: matched.id,
      competitorName: matched.name,
      sourceUrl: source.url,
      quote: usage.quote,
    });

    if (isNeo4jConfigured()) {
      try {
        await writeUsesEdge({
          orgId: args.orgId,
          companyId: args.companyId,
          competitorId: matched.id,
          sourceUrl: source.url,
        });
      } catch (error) {
        logger.warn({ orgId: args.orgId, err: String(error) }, 'best-effort USES edge sync failed');
      }
    }

    await emitAgentEvent({
      orgId: args.orgId,
      runId: args.runId,
      type: 'graph',
      message: `Verified USES edge: ${args.companyName} -> ${usage.competitor_name}`,
      data: { companyId: args.companyId, competitorId: matched.id, sourceUrl: source.url },
    });
  }

  if (isNeo4jConfigured() && savedSignals.length > 0) {
    try {
      for (const sig of savedSignals) {
        const src = args.sourcesByUrl.get(
          args.extraction.signals.find((s) => s.quote === sig.quote)?.source_url ?? '',
        );
        await upsertSignalNode({
          id: sig.id,
          orgId: args.orgId,
          type: sig.type,
          title: sig.title,
          sourceUrl: src?.url ?? '',
          strength: sig.strength,
          detectedAt: sig.detectedAt,
        });
        await writeHasSignalEdge({
          orgId: args.orgId,
          companyId: args.companyId,
          signalId: sig.id,
        });
      }
    } catch (error) {
      logger.warn({ orgId: args.orgId, err: String(error) }, 'best-effort Signal graph sync failed');
    }
  }

  if (savedSignals.length > 0) {
    await reScoreLeadsForCompany(args.orgId, args.companyId);
  }

  return ok({
    savedSignals,
    rejectedSignalsCount,
    verifiedUsesEdges,
    rejectedUsesCount,
  });
}
