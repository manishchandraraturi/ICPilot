import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/lib/db/client';
import { competitors, icpVersions, sources, suppressionList } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { icpFieldsSchema, type IcpFields } from '@/lib/icp/schema';
import { registerJobHandler } from '@/lib/jobs/registry';
import type { JobStepContext, JobStepHandler } from '@/lib/jobs/types';
import type { LlmClient } from '@/lib/llm/types';
import { ingestAndIndexUrl, retrieveRelevantChunks } from '@/lib/rag';
import { err, ok } from '@/lib/result';
import type { Scraper } from '@/lib/scrape';
import { executeWebSearch, type SearchProvider } from '@/lib/search';
import { verifyCandidateCitations, type SourceLookupEntry } from './citation-verifier';
import { extractCandidatesFromChunks } from './extractor';
import type { NegativeSignalContext } from './negative-signals';
import { persistVerifiedDiscoveryCandidate } from './persist';
import { planDiscoveryQueries } from './query-planner';
import {
  DEFAULT_DISCOVERY_BUDGET,
  discoveryBudgetSchema,
  type PlannedDiscoveryQuery,
} from './schema';

export const DISCOVERY_JOB_TYPE = 'discovery' as const;

export const discoveryJobParamsSchema = z
  .object({
    icpVersionId: z.string().uuid(),
    budget: discoveryBudgetSchema.default(DEFAULT_DISCOVERY_BUDGET),
  })
  .strict();

export interface DiscoveryJobDeps {
  llmClient?: LlmClient;
  scraper?: Scraper;
  searchProviders?: SearchProvider[];
}

interface DiscoveryCursor {
  stage: 'plan' | 'execute_query';
  queries: PlannedDiscoveryQuery[];
  queryIndex: number;
  pagesFetched: number;
  candidatesProcessed: number;
  savedLeads: number;
  excludedLeads: number;
  rejectedCandidates: number;
}

function parseCursor(raw: Record<string, unknown>): DiscoveryCursor {
  return {
    stage: raw.stage === 'execute_query' ? 'execute_query' : 'plan',
    queries: Array.isArray(raw.queries) ? (raw.queries as PlannedDiscoveryQuery[]) : [],
    queryIndex: typeof raw.queryIndex === 'number' ? raw.queryIndex : 0,
    pagesFetched: typeof raw.pagesFetched === 'number' ? raw.pagesFetched : 0,
    candidatesProcessed: typeof raw.candidatesProcessed === 'number' ? raw.candidatesProcessed : 0,
    savedLeads: typeof raw.savedLeads === 'number' ? raw.savedLeads : 0,
    excludedLeads: typeof raw.excludedLeads === 'number' ? raw.excludedLeads : 0,
    rejectedCandidates: typeof raw.rejectedCandidates === 'number' ? raw.rejectedCandidates : 0,
  };
}

async function loadIcpAndNegativeContext(
  orgId: string,
  icpVersionId: string,
): Promise<{ productId: string; icpFields: IcpFields; negativeContext: NegativeSignalContext } | null> {
  const db = getDb();
  const [icpRow] = await db
    .select({
      productId: icpVersions.productId,
      fields: icpVersions.fields,
    })
    .from(icpVersions)
    .where(and(eq(icpVersions.id, icpVersionId), eq(icpVersions.orgId, orgId)))
    .limit(1);

  if (!icpRow) return null;
  const parsedFields = icpFieldsSchema.safeParse(icpRow.fields);
  if (!parsedFields.success) return null;

  const [suppRows, compRows] = await Promise.all([
    db.select({ email: suppressionList.email }).from(suppressionList).where(eq(suppressionList.orgId, orgId)),
    db.select({ name: competitors.name }).from(competitors).where(eq(competitors.orgId, orgId)),
  ]);

  const suppressedDomains = new Set<string>();
  for (const row of suppRows) {
    const parts = row.email.trim().toLowerCase().split('@');
    if (parts[1]) suppressedDomains.add(parts[1]);
  }

  return {
    productId: icpRow.productId,
    icpFields: parsedFields.data,
    negativeContext: {
      icpFields: parsedFields.data,
      suppressedDomains,
      existingCustomerNames: new Set<string>(),
      competitorNames: new Set(compRows.map((r) => r.name.trim().toLowerCase())),
    },
  };
}

async function ingestSearchUrls(args: {
  orgId: string;
  urls: string[];
  maxPages: number;
  deadlineMs: number;
  deps?: DiscoveryJobDeps;
}): Promise<{ sourceMap: Map<string, SourceLookupEntry>; fetchedCount: number }> {
  const sourceMap = new Map<string, SourceLookupEntry>();
  let fetchedCount = 0;

  for (const url of args.urls) {
    if (fetchedCount >= args.maxPages || Date.now() >= args.deadlineMs - 2_000) {
      break;
    }
    const ingested = await ingestAndIndexUrl({
      orgId: args.orgId,
      url,
      scraper: args.deps?.scraper,
      llmClient: args.deps?.llmClient,
    });
    if (!ingested.ok) continue;

    fetchedCount += 1;
    const [srcRow] = await getDb()
      .select({
        id: sources.id,
        url: sources.url,
        text: sources.text,
        fetchedAt: sources.fetchedAt,
      })
      .from(sources)
      .where(eq(sources.id, ingested.value.source.id))
      .limit(1);

    if (srcRow) {
      sourceMap.set(srcRow.url, {
        id: srcRow.id,
        url: srcRow.url,
        text: srcRow.text ?? '',
        fetchedAt: (srcRow.fetchedAt ?? new Date()).toISOString(),
      });
    }
  }

  return { sourceMap, fetchedCount };
}

async function executeQueryStep(
  ctx: JobStepContext,
  cursor: DiscoveryCursor,
  icpVersionId: string,
  budget: z.infer<typeof discoveryBudgetSchema>,
  deps?: DiscoveryJobDeps,
) {
  const currentQuery = cursor.queries[cursor.queryIndex];
  if (!currentQuery) {
    return ok({
      done: true,
      cursor: { ...cursor },
      progress: cursor.queryIndex,
      total: cursor.queries.length,
    });
  }

  const loaded = await loadIcpAndNegativeContext(ctx.orgId, icpVersionId);
  if (!loaded) {
    return err(new AppError('NOT_FOUND', 'Approved ICP version not found'));
  }

  const remainingPages = Math.max(0, budget.maxPages - cursor.pagesFetched);
  const searchRes = await executeWebSearch({
    orgId: ctx.orgId,
    query: currentQuery.query,
    opts: { maxResults: Math.min(5, Math.max(1, remainingPages)) },
    providers: deps?.searchProviders,
  });

  let pagesFetched = cursor.pagesFetched;
  let candidatesProcessed = cursor.candidatesProcessed;
  let savedLeads = cursor.savedLeads;
  let excludedLeads = cursor.excludedLeads;
  let rejectedCandidates = cursor.rejectedCandidates;

  if (searchRes.ok && searchRes.value.hits.length > 0 && remainingPages > 0) {
    const urls = searchRes.value.hits.map((r) => r.url);
    const { sourceMap, fetchedCount } = await ingestSearchUrls({
      orgId: ctx.orgId,
      urls,
      maxPages: remainingPages,
      deadlineMs: ctx.deadlineMs,
      deps,
    });
    pagesFetched += fetchedCount;

    const ragRes = await retrieveRelevantChunks({
      orgId: ctx.orgId,
      query: currentQuery.query,
      k: 8,
      llmClient: deps?.llmClient,
    });

    if (ragRes.ok && ragRes.value.length > 0) {
      const extractRes = await extractCandidatesFromChunks({
        orgId: ctx.orgId,
        runId: ctx.jobId,
        chunks: ragRes.value,
        llmClient: deps?.llmClient,
      });

      if (extractRes.ok) {
        for (const candidate of extractRes.value) {
          if (candidatesProcessed >= budget.maxCandidates) break;
          candidatesProcessed += 1;

          const verification = verifyCandidateCitations({ candidate, sourcesByUrl: sourceMap });
          const persisted = await persistVerifiedDiscoveryCandidate({
            orgId: ctx.orgId,
            runId: ctx.jobId,
            productId: loaded.productId,
            icpVersionId,
            verification,
            negativeContext: loaded.negativeContext,
            icpPersonas: loaded.icpFields.personas,
          });

          if (persisted.ok) {
            if (!persisted.value.saved) {
              rejectedCandidates += 1;
            } else if (persisted.value.excluded) {
              excludedLeads += 1;
            } else {
              savedLeads += 1;
            }
          }
        }
      }
    }
  }

  const nextQueryIndex = cursor.queryIndex + 1;
  const done =
    nextQueryIndex >= cursor.queries.length ||
    pagesFetched >= budget.maxPages ||
    candidatesProcessed >= budget.maxCandidates;

  const nextCursor: DiscoveryCursor = {
    stage: 'execute_query',
    queries: cursor.queries,
    queryIndex: nextQueryIndex,
    pagesFetched,
    candidatesProcessed,
    savedLeads,
    excludedLeads,
    rejectedCandidates,
  };

  return ok({
    done,
    cursor: { ...nextCursor },
    progress: nextQueryIndex,
    total: cursor.queries.length,
  });
}

/**
 * Creates the resumable `'discovery'` job step handler (architecture.md §7.1 & §10).
 */
export function createDiscoveryStepHandler(deps?: DiscoveryJobDeps): JobStepHandler {
  return async (ctx: JobStepContext) => {
    const parsedParams = discoveryJobParamsSchema.safeParse(ctx.params);
    if (!parsedParams.success) {
      return err(new AppError('VALIDATION', 'Invalid discovery job parameters'));
    }

    const { icpVersionId, budget } = parsedParams.data;
    const cursor = parseCursor(ctx.cursor);

    if (cursor.stage === 'plan') {
      const planRes = await planDiscoveryQueries({
        orgId: ctx.orgId,
        runId: ctx.jobId,
        icpVersionId,
        maxQueries: budget.maxQueries,
        llmClient: deps?.llmClient,
      });
      if (!planRes.ok) {
        return err(planRes.error);
      }

      const plannedQueries = planRes.value.queries;
      const nextCursor: DiscoveryCursor = {
        stage: 'execute_query',
        queries: plannedQueries,
        queryIndex: 0,
        pagesFetched: 0,
        candidatesProcessed: 0,
        savedLeads: 0,
        excludedLeads: 0,
        rejectedCandidates: 0,
      };
      return ok({
        done: plannedQueries.length === 0,
        cursor: { ...nextCursor },
        progress: 0,
        total: plannedQueries.length,
      });
    }

    return executeQueryStep(ctx, cursor, icpVersionId, budget, deps);
  };
}

registerJobHandler(DISCOVERY_JOB_TYPE, createDiscoveryStepHandler());
