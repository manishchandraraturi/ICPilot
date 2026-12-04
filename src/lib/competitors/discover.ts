import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { sources } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { listIcpVersions } from '@/lib/icp';
import { getOrCreateActiveIntake } from '@/lib/intake/service';
import { createLlmClient, type LlmClient } from '@/lib/llm';
import {
  formatSourcesForPrompt,
  ingestAndIndexUrl,
  retrieveRelevantChunks,
  UNTRUSTED_SOURCE_INSTRUCTION,
} from '@/lib/rag';
import { err, ok, type Result } from '@/lib/result';
import type { Scraper } from '@/lib/scrape';
import { executeWebSearch, type SearchProvider } from '@/lib/search';
import { verifyAndPersistCompetitor } from './persist';
import { competitorExtractionOutputSchema, competitorQueryPlanSchema } from './schema';
import type { CompetitorSourceEntry, DiscoverCompetitorsResult } from './types';

async function ingestCompetitorPages(args: {
  orgId: string;
  urls: string[];
  maxPages: number;
  scraper?: Scraper;
  llmClient?: LlmClient;
}): Promise<Map<string, CompetitorSourceEntry>> {
  const sourceMap = new Map<string, CompetitorSourceEntry>();
  let fetched = 0;

  for (const url of args.urls) {
    if (fetched >= args.maxPages) break;
    const ingested = await ingestAndIndexUrl({
      orgId: args.orgId,
      url,
      scraper: args.scraper,
      llmClient: args.llmClient,
    });
    if (!ingested.ok) continue;
    fetched += 1;

    const [src] = await getDb()
      .select({
        id: sources.id,
        url: sources.url,
        text: sources.text,
        fetchedAt: sources.fetchedAt,
      })
      .from(sources)
      .where(eq(sources.id, ingested.value.source.id))
      .limit(1);

    if (src) {
      sourceMap.set(src.url, {
        id: src.id,
        url: src.url,
        text: src.text ?? '',
        fetchedAt: (src.fetchedAt ?? new Date()).toISOString(),
      });
    }
  }

  return sourceMap;
}

/**
 * Discovers, classifies, verifies, and persists competitors for the active product (COM-01..COM-03).
 */
export async function discoverCompetitors(args: {
  orgId: string;
  runId?: string;
  maxQueries?: number;
  maxPages?: number;
  llmClient?: LlmClient;
  scraper?: Scraper;
  searchProviders?: SearchProvider[];
}): Promise<Result<DiscoverCompetitorsResult, AppError>> {
  const runId = args.runId ?? randomUUID();
  const maxQueries = Math.max(1, Math.min(args.maxQueries ?? 4, 8));
  const maxPages = Math.max(1, Math.min(args.maxPages ?? 12, 24));
  const llm = args.llmClient ?? createLlmClient();

  const intakeRes = await getOrCreateActiveIntake(args.orgId);
  if (!intakeRes.ok) return err(intakeRes.error);
  const intake = intakeRes.value;

  const hasContext =
    Boolean(intake.data.product_name?.trim()) ||
    Boolean(intake.data.one_liner?.trim()) ||
    intake.data.features.length > 0;
  if (!hasContext) {
    return err(
      new AppError('VALIDATION', 'Complete product intake before running competitor discovery'),
    );
  }

  const icpRes = await listIcpVersions(args.orgId, intake.productId);
  const latestIcp = icpRes.ok ? (icpRes.value.find((v) => v.status === 'approved') ?? icpRes.value[0]) : undefined;

  await emitAgentEvent({
    orgId: args.orgId,
    runId,
    type: 'reason',
    message: `Planning competitor discovery queries for ${intake.data.product_name ?? 'product'}`,
  });

  const planRes = await llm.generateObject({
    schema: competitorQueryPlanSchema,
    system: 'Plan concise web search queries to find direct, indirect, and alternative competitors.',
    prompt: JSON.stringify({
      productName: intake.data.product_name,
      oneLiner: intake.data.one_liner,
      features: intake.data.features,
      icpIndustries: latestIcp?.fields.industries.map((i) => i.value.name) ?? [],
      maxQueries,
    }),
  });
  if (!planRes.ok) return err(planRes.error);

  const queries = planRes.value.queries.slice(0, maxQueries);
  const urlSet = new Set<string>();
  for (const query of queries) {
    const searchRes = await executeWebSearch({
      orgId: args.orgId,
      runId,
      query,
      opts: { maxResults: 5 },
      providers: args.searchProviders,
    });
    if (searchRes.ok) {
      for (const hit of searchRes.value.hits) {
        urlSet.add(hit.url);
      }
    }
  }

  const sourceMap = await ingestCompetitorPages({
    orgId: args.orgId,
    urls: Array.from(urlSet),
    maxPages,
    scraper: args.scraper,
    llmClient: llm,
  });

  if (sourceMap.size === 0) {
    return ok({
      runId,
      productId: intake.productId,
      competitorsSaved: 0,
      verifiedClaims: 0,
      rejectedClaims: 0,
    });
  }

  const ragRes = await retrieveRelevantChunks({
    orgId: args.orgId,
    query: `${intake.data.product_name ?? ''} competitors pricing alternatives`,
    k: 12,
    llmClient: llm,
  });
  if (!ragRes.ok) return err(ragRes.error);

  const formattedSources = formatSourcesForPrompt(ragRes.value);
  const extractRes = await llm.generateObject({
    schema: competitorExtractionOutputSchema,
    system: `${UNTRUSTED_SOURCE_INSTRUCTION}\nExtract direct, indirect, and alternative competitors with verbatim quotes. If pricing is not explicitly public, set is_public=false and price_notes="Pricing not public".`,
    prompt: `Product: ${intake.data.product_name ?? 'Unknown'}\n\n${formattedSources}`,
  });
  if (!extractRes.ok) return err(extractRes.error);

  let competitorsSaved = 0;
  let verifiedClaims = 0;
  let rejectedClaims = 0;

  for (const candidate of extractRes.value.competitors) {
    const persisted = await verifyAndPersistCompetitor({
      orgId: args.orgId,
      productId: intake.productId,
      runId,
      candidate,
      sourcesByUrl: sourceMap,
    });
    if (persisted.ok) {
      competitorsSaved += 1;
      verifiedClaims += persisted.value.verifiedClaimsCount;
      rejectedClaims += persisted.value.rejectedClaimsCount;
    }
  }

  return ok({
    runId,
    productId: intake.productId,
    competitorsSaved,
    verifiedClaims,
    rejectedClaims,
  });
}
