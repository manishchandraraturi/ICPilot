import type { AppError } from '@/lib/errors';
import type { Result } from '@/lib/result';

export interface SearchHit {
  url: string;
  title: string;
  snippet: string;
  publishedAt?: string;
}

export interface SearchOptions {
  maxResults?: number;
  recencyDays?: number;
}

export interface SearchProvider {
  name: string;
  search(q: string, opts?: SearchOptions): Promise<Result<SearchHit[], AppError>>;
}
