import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/lib/db/client';
import { competitorClaims, competitors, sources } from '@/lib/db/schema';
import { verifyCitation } from '@/lib/discovery';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { getOrCreateActiveIntake } from '@/lib/intake/service';
import { createLlmClient, type LlmClient } from '@/lib/llm';
import { formatSourcesForPrompt, UNTRUSTED_SOURCE_INSTRUCTION, type RetrievedChunk } from '@/lib/rag';
import { err, ok, type Result } from '@/lib/result';
import type { SourceType } from '@/lib/scrape';
import type { CompetitorSourceEntry } from './types';

export const citedComparisonPointSchema = z
  .object({
    point: z.string().trim().min(4).max(300),
    category: z
      .enum(['architecture', 'workflow', 'trust_citations', 'pricing', 'integration', 'other'])
      .default('other'),
    quote: z.string().trim().min(8).max(400),
    source_url: z.string().min(1),
  })
  .strict();

export const competitorDifferentiationOutputSchema = z
  .object({
    positioning: z.string().trim().min(8).max(500),
    value_props: z.array(citedComparisonPointSchema).max(8).default([]),
    advantages_vs_us: z.array(citedComparisonPointSchema).max(8).default([]),
    differentiators_ours: z.array(citedComparisonPointSchema).max(8).default([]),
  })
  .strict();

export type CitedComparisonPoint = z.infer<typeof citedComparisonPointSchema>;

export interface VerifiedComparisonPoint {
  point: string;
  category: string;
  quote: string;
  url: string;
  sourceId: string | null;
  verified: true;
}

export function verifyComparisonPoints(args: {
  points: CitedComparisonPoint[];
  sourcesByUrl: ReadonlyMap<string, CompetitorSourceEntry>;
  intakeCorpusText?: string;
  allowIntakeCitation?: boolean;
}): {
  verified: VerifiedComparisonPoint[];
  rejected: Array<{ point: string; reason: string }>;
} {
  const verified: VerifiedComparisonPoint[] = [];
  const rejected: Array<{ point: string; reason: string }> = [];

  for (const item of args.points) {
    if (args.allowIntakeCitation && item.source_url === 'intake://product' && args.intakeCorpusText) {
      const check = verifyCitation({
        quote: item.quote,
        sourceText: args.intakeCorpusText,
        url: 'intake://product',
        fetchedAt: new Date().toISOString(),
      });
      if (check.verified) {
        verified.push({
          point: item.point,
          category: item.category,
          quote: item.quote,
          url: 'intake://product',
          sourceId: null,
          verified: true,
        });
      } else {
        rejected.push({ point: item.point, reason: 'Quote not found in intake://product' });
      }
      continue;
    }

    const source = args.sourcesByUrl.get(item.source_url);
    if (!source) {
      rejected.push({ point: item.point, reason: `Source URL not found: ${item.source_url}` });
      continue;
    }

    const check = verifyCitation({
      quote: item.quote,
      sourceText: source.text,
      url: source.url,
      fetchedAt: source.fetchedAt,
    });
    if (check.verified) {
      verified.push({
        point: item.point,
        category: item.category,
        quote: item.quote,
        url: source.url,
        sourceId: source.id,
        verified: true,
      });
    } else {
      rejected.push({ point: item.point, reason: 'Quote failed citation verification' });
    }
  }

  return { verified, rejected };
}

function buildIntakeCorpus(data: {
  product_name: string | null;
  one_liner: string | null;
  features: string[];
  pricing: { model: string | null };
  reference_customers: Array<{ name: string }>;
}): string {
  return [
    data.product_name ?? '',
    data.one_liner ?? '',
    ...data.features,
    data.pricing.model ?? '',
    ...data.reference_customers.map((c) => c.name),
  ]
    .filter((s) => s.trim().length > 0)
    .join('. ');
}

/**
 * Generates comparative positioning, advantages, and differentiators for a
 * competitor, verifying every claim with pure-code verifyCitation() (COM-04).
 */
export async function generateCompetitorDifferentiation(args: {
  orgId: string;
  competitorId: string;
  runId?: string;
  llmClient?: LlmClient;
}): Promise<
  Result<
    {
      competitorId: string;
      positioning: string;
      valueProps: VerifiedComparisonPoint[];
      advantagesVsUs: VerifiedComparisonPoint[];
      differentiatorsOurs: VerifiedComparisonPoint[];
      rejectedCount: number;
    },
    AppError
  >
> {
  const db = getDb();
  const runId = args.runId ?? randomUUID();

  const [comp] = await db
    .select()
    .from(competitors)
    .where(and(eq(competitors.id, args.competitorId), eq(competitors.orgId, args.orgId)))
    .limit(1);
  if (!comp) return err(new AppError('NOT_FOUND', 'Competitor not found'));

  const intakeRes = await getOrCreateActiveIntake(args.orgId);
  if (!intakeRes.ok) return err(intakeRes.error);
  const intakeCorpusText = buildIntakeCorpus(intakeRes.value.data);

  const claimRows = await db
    .select()
    .from(competitorClaims)
    .where(and(eq(competitorClaims.competitorId, comp.id), eq(competitorClaims.verified, true)));

  const sourceIds = Array.from(
    new Set(claimRows.map((c) => c.sourceId).filter((id): id is string => Boolean(id))),
  );
  const sourcesByUrl = new Map<string, CompetitorSourceEntry>();
  const chunks: RetrievedChunk[] = [];

  if (sourceIds.length > 0) {
    const srcRows = await db.select().from(sources).where(inArray(sources.id, sourceIds));
    for (const s of srcRows) {
      sourcesByUrl.set(s.url, {
        id: s.id,
        url: s.url,
        text: s.text ?? '',
        fetchedAt: (s.fetchedAt ?? new Date()).toISOString(),
      });
      chunks.push({
        chunkId: s.id,
        sourceId: s.id,
        url: s.url,
        sourceType: s.sourceType as SourceType,
        title: s.title,
        text: s.text ?? '',
        chunkIndex: 0,
        similarity: 1,
      });
    }
  }

  const llm = args.llmClient ?? createLlmClient();
  const formattedSources = formatSourcesForPrompt(chunks);
  const llmRes = await llm.generateObject({
    schema: competitorDifferentiationOutputSchema,
    system: `${UNTRUSTED_SOURCE_INSTRUCTION}\nCompare our product against the competitor. Every point MUST include a verbatim quote. Competitor points must cite a competitor source URL; our differentiators may cite a competitor URL or "intake://product".`,
    prompt: `Competitor: ${comp.name} (${comp.category})\n<product_intake>${intakeCorpusText}</product_intake>\n\n${formattedSources}`,
  });
  if (!llmRes.ok) return err(llmRes.error);

  const vp = verifyComparisonPoints({
    points: llmRes.value.value_props,
    sourcesByUrl,
    allowIntakeCitation: false,
  });
  const adv = verifyComparisonPoints({
    points: llmRes.value.advantages_vs_us,
    sourcesByUrl,
    allowIntakeCitation: false,
  });
  const diff = verifyComparisonPoints({
    points: llmRes.value.differentiators_ours,
    sourcesByUrl,
    intakeCorpusText,
    allowIntakeCitation: true,
  });

  const allRejected = [...vp.rejected, ...adv.rejected, ...diff.rejected];
  for (const r of allRejected) {
    await emitAgentEvent({
      orgId: args.orgId,
      runId,
      type: 'cite_reject',
      message: `Dropped uncited differentiation point for ${comp.name}: ${r.point}`,
      data: { competitorId: comp.id, reason: r.reason },
    });
  }

  await db
    .update(competitors)
    .set({
      positioning: llmRes.value.positioning,
      valueProps: vp.verified,
      advantagesVsUs: adv.verified,
      differentiatorsOurs: diff.verified,
    })
    .where(eq(competitors.id, comp.id));

  await emitAgentEvent({
    orgId: args.orgId,
    runId,
    type: 'cite_ok',
    message: `Generated differentiation for ${comp.name} (${diff.verified.length} differentiator(s), ${allRejected.length} rejected)`,
    data: { competitorId: comp.id, rejectedCount: allRejected.length },
  });

  return ok({
    competitorId: comp.id,
    positioning: llmRes.value.positioning,
    valueProps: vp.verified,
    advantagesVsUs: adv.verified,
    differentiatorsOurs: diff.verified,
    rejectedCount: allRejected.length,
  });
}
