import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/lib/db/client';
import { competitors } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { registerJobHandler } from '@/lib/jobs/registry';
import type { JobStepContext, JobStepHandler } from '@/lib/jobs/types';
import type { LlmClient } from '@/lib/llm/types';
import { err, ok } from '@/lib/result';
import type { Scraper } from '@/lib/scrape';
import type { SearchProvider } from '@/lib/search';
import { generateCompetitorDifferentiation } from './differentiation';
import { discoverCompetitors } from './discover';

export const COMPETITORS_JOB_TYPE = 'competitors' as const;

export const competitorsJobParamsSchema = z
  .object({
    maxQueries: z.number().int().min(1).max(8).default(4),
    maxPages: z.number().int().min(1).max(20).default(12),
  })
  .strict();

export interface CompetitorsJobDeps {
  llmClient?: LlmClient;
  scraper?: Scraper;
  searchProviders?: SearchProvider[];
}

interface CompetitorsCursor {
  stage: 'discover' | 'differentiate';
  competitorIds: string[];
  diffIndex: number;
  competitorsSaved: number;
  verifiedClaims: number;
  rejectedClaims: number;
}

function parseCursor(raw: Record<string, unknown>): CompetitorsCursor {
  return {
    stage: raw.stage === 'differentiate' ? 'differentiate' : 'discover',
    competitorIds: Array.isArray(raw.competitorIds) ? (raw.competitorIds as string[]) : [],
    diffIndex: typeof raw.diffIndex === 'number' ? raw.diffIndex : 0,
    competitorsSaved: typeof raw.competitorsSaved === 'number' ? raw.competitorsSaved : 0,
    verifiedClaims: typeof raw.verifiedClaims === 'number' ? raw.verifiedClaims : 0,
    rejectedClaims: typeof raw.rejectedClaims === 'number' ? raw.rejectedClaims : 0,
  };
}

/**
 * Creates the resumable `'competitors'` job step handler (architecture.md §6 & §10).
 */
export function createCompetitorsStepHandler(deps?: CompetitorsJobDeps): JobStepHandler {
  return async (ctx: JobStepContext) => {
    const parsed = competitorsJobParamsSchema.safeParse(ctx.params);
    if (!parsed.success) {
      return err(new AppError('VALIDATION', 'Invalid competitors job parameters'));
    }

    const cursor = parseCursor(ctx.cursor);

    if (cursor.stage === 'discover') {
      const discRes = await discoverCompetitors({
        orgId: ctx.orgId,
        runId: ctx.jobId,
        maxQueries: parsed.data.maxQueries,
        maxPages: parsed.data.maxPages,
        llmClient: deps?.llmClient,
        scraper: deps?.scraper,
        searchProviders: deps?.searchProviders,
      });
      if (!discRes.ok) return err(discRes.error);

      const rows = await getDb()
        .select({ id: competitors.id })
        .from(competitors)
        .where(
          and(
            eq(competitors.orgId, ctx.orgId),
            eq(competitors.productId, discRes.value.productId),
            eq(competitors.isDemo, false),
          ),
        );
      const competitorIds = rows.map((r) => r.id);

      const nextCursor: CompetitorsCursor = {
        stage: 'differentiate',
        competitorIds,
        diffIndex: 0,
        competitorsSaved: discRes.value.competitorsSaved,
        verifiedClaims: discRes.value.verifiedClaims,
        rejectedClaims: discRes.value.rejectedClaims,
      };
      return ok({
        done: competitorIds.length === 0,
        cursor: { ...nextCursor },
        progress: 1,
        total: competitorIds.length + 1,
      });
    }

    const compId = cursor.competitorIds[cursor.diffIndex];
    if (!compId) {
      return ok({
        done: true,
        cursor: { ...cursor },
        progress: cursor.competitorIds.length + 1,
        total: cursor.competitorIds.length + 1,
      });
    }

    await generateCompetitorDifferentiation({
      orgId: ctx.orgId,
      competitorId: compId,
      runId: ctx.jobId,
      llmClient: deps?.llmClient,
    });

    const nextDiffIndex = cursor.diffIndex + 1;
    const done = nextDiffIndex >= cursor.competitorIds.length;
    const nextCursor: CompetitorsCursor = {
      ...cursor,
      diffIndex: nextDiffIndex,
    };

    return ok({
      done,
      cursor: { ...nextCursor },
      progress: 1 + nextDiffIndex,
      total: cursor.competitorIds.length + 1,
    });
  };
}

registerJobHandler(COMPETITORS_JOB_TYPE, createCompetitorsStepHandler());
