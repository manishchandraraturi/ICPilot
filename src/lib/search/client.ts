import { CACHE_TTL_MS, buildCacheKey, getCachedJson, setCachedJson } from '@/lib/cache';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { logger } from '@/lib/logger';
import { checkAndConsumeQuota } from '@/lib/quota';
import { err, ok, type Result } from '@/lib/result';
import { createSerperProvider } from './serper';
import { createTavilyProvider } from './tavily';
import type { SearchHit, SearchOptions, SearchProvider } from './types';

export interface SearchExecutionResult {
  provider: string;
  cached: boolean;
  hits: SearchHit[];
}

export async function executeWebSearch(args: {
  orgId: string;
  runId?: string;
  query: string;
  opts?: SearchOptions;
  providers?: SearchProvider[];
}): Promise<Result<SearchExecutionResult, AppError>> {
  const query = args.query.trim().replace(/\s+/g, ' ');
  if (!query) {
    return err(new AppError('VALIDATION', 'Search query must not be empty'));
  }

  const maxResults = Math.min(20, Math.max(1, args.opts?.maxResults ?? 5));
  const recencyDays = args.opts?.recencyDays;
  const cacheKey = buildCacheKey(
    'web_search',
    JSON.stringify({ q: query.toLowerCase(), maxResults, recencyDays }),
  );

  const cached = await getCachedJson<{ provider: string; hits: SearchHit[] }>(
    cacheKey,
    args.orgId,
  );
  if (cached) {
    await emitAgentEvent({
      orgId: args.orgId,
      runId: args.runId ?? null,
      type: 'search',
      message: `Search cache hit for "${query}" (${cached.hits.length} results)`,
      data: { provider: cached.provider, cached: true, count: cached.hits.length },
    });
    return ok({ provider: cached.provider, cached: true, hits: cached.hits });
  }

  const providers = args.providers ?? [createTavilyProvider(), createSerperProvider()];
  let lastError: AppError = new AppError(
    'NOT_CONFIGURED',
    'No web search provider is configured (set TAVILY_API_KEY or SERPER_API_KEY)',
  );

  for (const provider of providers) {
    const quotaRes = await checkAndConsumeQuota({
      orgId: args.orgId,
      provider: provider.name,
      units: 1,
    });
    if (!quotaRes.ok) {
      lastError = quotaRes.error;
      continue;
    }

    const searchRes = await provider.search(query, { maxResults, recencyDays });
    if (searchRes.ok) {
      await setCachedJson({
        key: cacheKey,
        orgId: args.orgId,
        value: { provider: provider.name, hits: searchRes.value },
        ttlMs: CACHE_TTL_MS.search,
      });
      await emitAgentEvent({
        orgId: args.orgId,
        runId: args.runId ?? null,
        type: 'search',
        message: `Web search via ${provider.name}: "${query}" (${searchRes.value.length} results)`,
        data: { provider: provider.name, cached: false, count: searchRes.value.length },
      });
      return ok({ provider: provider.name, cached: false, hits: searchRes.value });
    }

    lastError = searchRes.error;
    logger.warn(
      { orgId: args.orgId, provider: provider.name, code: searchRes.error.code },
      'web search provider failed',
    );
  }

  return err(lastError);
}
