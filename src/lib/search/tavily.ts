import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { withTimeoutAndRetry } from '@/lib/llm/retry';
import { err, ok, type Result } from '@/lib/result';
import type { SearchHit, SearchOptions, SearchProvider } from './types';

const tavilyResponseSchema = z
  .object({
    results: z
      .array(
        z
          .object({
            url: z.string(),
            title: z.string().optional().default(''),
            content: z.string().optional().default(''),
            published_date: z.string().nullable().optional(),
          })
          .passthrough(),
      )
      .default([]),
  })
  .passthrough();

function isHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function mapHttpError(status: number): AppError {
  if (status === 401) return new AppError('UNAUTHENTICATED', 'Tavily API key rejected');
  if (status === 403) return new AppError('FORBIDDEN', 'Tavily API access forbidden');
  if (status === 429) return new AppError('RATE_LIMITED', 'Tavily rate limit exceeded');
  if (status >= 500) return new AppError('UPSTREAM', `Tavily HTTP ${status}`);
  return new AppError('VALIDATION', `Tavily HTTP ${status}`);
}

export function createTavilyProvider(config?: {
  apiKey?: string;
  baseUrl?: string;
}): SearchProvider {
  return {
    name: 'tavily',
    async search(q: string, opts?: SearchOptions): Promise<Result<SearchHit[], AppError>> {
      const env = getServerEnv();
      const apiKey = config?.apiKey ?? env.TAVILY_API_KEY;
      if (!apiKey) {
        return err(new AppError('NOT_CONFIGURED', 'Tavily API key is not configured'));
      }

      const query = q.trim();
      if (!query) {
        return err(new AppError('VALIDATION', 'Search query must not be empty'));
      }

      const maxResults = Math.min(20, Math.max(1, opts?.maxResults ?? 5));
      const base = (config?.baseUrl ?? 'https://api.tavily.com').replace(/\/+$/, '');

      try {
        const rawJson = await withTimeoutAndRetry(async (signal) => {
          const res = await fetch(`${base}/search`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              api_key: apiKey,
              query,
              max_results: maxResults,
              search_depth: 'basic',
              ...(opts?.recencyDays ? { days: opts.recencyDays } : {}),
            }),
            signal,
          });
          if (!res.ok) throw mapHttpError(res.status);
          return (await res.json()) as unknown;
        });

        const parsed = tavilyResponseSchema.safeParse(rawJson);
        if (!parsed.success) {
          return err(new AppError('UPSTREAM', 'Invalid Tavily response format'));
        }

        const hits: SearchHit[] = parsed.data.results
          .filter((r) => isHttpUrl(r.url))
          .map((r) => ({
            url: r.url,
            title: r.title || r.url,
            snippet: r.content,
            ...(r.published_date ? { publishedAt: r.published_date } : {}),
          }));

        return ok(hits);
      } catch (error) {
        if (error instanceof AppError) return err(error);
        return err(
          new AppError(
            'UPSTREAM',
            error instanceof Error ? error.message : 'Tavily search failed',
          ),
        );
      }
    },
  };
}
