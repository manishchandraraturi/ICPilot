import type { AppError } from '@/lib/errors';
import type { Result } from '@/lib/result';

export type SourceType = 'website' | 'filing' | 'press' | 'job_posting' | 'other';

export interface ScrapedPage {
  url: string;
  title: string;
  text: string;
  fetchedAt: string;
  contentHash: string;
  sourceType: SourceType;
}

export interface Scraper {
  fetchPage(url: string): Promise<Result<ScrapedPage, AppError>>;
}
