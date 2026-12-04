import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { withTimeoutAndRetry } from '@/lib/llm/retry';
import { err, ok, type Result } from '@/lib/result';
import type { SearchHit, SearchOptions, SearchProvider } from './types';

const serperResponseSchema = z
  .object({
    organic: z
      .array(
        z
          .object({
            link: z.string(),
            title: z.string().optional().default(''),
            snippet: z.string().optional().default(''),
            date: z.string().optional(),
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

function toTbs(recencyDays?: number): string | undefined {
  if (!recencyDays) return undefined;
  if (recencyDays <= 1) return 'qdr:d';
  if (recencyDays <= 7) return 'qdr:w';
  if (recencyDays <= 31) return 'qdr:m';
  return 'qdr:y';
}

function mapHttpError(status: number): AppError {
  if (status === 401) return new AppError('UNAUTHENTICATED', 'Serper API key rejected');
  if (status === 403) return new AppError('FORBIDDEN', 'Serper API access forbidden');
  if (status === 429) return new AppError('RATE_LIMITED', 'Serper rate limit exceeded');
  if (status >= 500) return new AppError('UPSTREAM', `Serper HTTP ${status}`);
  return new AppError('VALIDATION', `Serper HTTP ${status}`);
}

export function createSerperProvider(config?: {
  apiKey?: string;
  baseUrl?: string;
}): SearchProvider {
  return {
    name: 'serper',
    async search(q: string, opts?: SearchOptions): Promise<Result<SearchHit[], AppError>> {
      const env = getServerEnv();
      const apiKey = config?.apiKey ?? env.SERPER_API_KEY;
      if (!apiKey) {
        return err(new AppError('NOT_CONFIGURED', 'Serper API key is not configured'));
      }

      const query = q.trim();
      if (!query) {
        return err(new AppError('VALIDATION', 'Search query must not be empty'));
      }

      const num = Math.min(20, Math.max(1, opts?.maxResults ?? 5));
      const tbs = toTbs(opts?.recencyDays);
      const base = (config?.baseUrl ?? 'https://google.serper.dev').replace(/\/+$/, '');

      try {
        const rawJson = await withTimeoutAndRetry(async (signal) => {
          const res = await fetch(`${base}/search`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-API-KEY': apiKey,
            },
            body: JSON.stringify({ q: query, num, ...(tbs ? { tbs } : {}) }),
            signal,
          });
          if (!res.ok) throw mapHttpError(res.status);
          return (await res.json()) as unknown;
        });

        const parsed = serperResponseSchema.safeParse(rawJson);
        if (!parsed.success) {
          return err(new AppError('UPSTREAM', 'Invalid Serper response format'));
        }

        const hits: SearchHit[] = parsed.data.organic
          .filter((r) => isHttpUrl(r.link))
          .map((r) => ({
            url: r.link,
            title: r.title || r.link,
            snippet: r.snippet,
            ...(r.date ? { publishedAt: r.date } : {}),
          }));

        return ok(hits);
      } catch (error) {
        if (error instanceof AppError) return err(error);
        return err(
          new AppError(
            'UPSTREAM',
            error instanceof Error ? error.message : 'Serper search failed',
          ),
        );
      }
    },
  };
}
