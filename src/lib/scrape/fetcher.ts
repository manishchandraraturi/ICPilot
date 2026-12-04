import { createHash } from 'node:crypto';
import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import { checkRobotsAllowed } from './robots';
import { classifySourceType } from './source-type';
import { validateScrapeUrl, type DnsLookupFn } from './ssrf';
import type { ScrapedPage, Scraper } from './types';

export const SCRAPE_TIMEOUT_MS = 15_000 as const;
export const MAX_SCRAPE_BYTES = 2 * 1024 * 1024;
export const MAX_REDIRECTS = 3 as const;
export const USER_AGENT = 'ICPilotBot/1.0 (+https://icpilot.app/bot)';
export const DEFAULT_DOMAIN_DELAY_MS = 1000 as const;

const ALLOWED_CONTENT_TYPES = [
  'text/html',
  'application/xhtml+xml',
  'text/plain',
  'application/json',
];

const domainLastFetch = new Map<string, number>();

async function enforceDomainDelay(hostname: string, delayMs: number): Promise<void> {
  if (delayMs <= 0) return;
  const last = domainLastFetch.get(hostname) ?? 0;
  const wait = delayMs - (Date.now() - last);
  if (wait > 0) {
    await new Promise((r) => setTimeout(r, wait));
  }
  domainLastFetch.set(hostname, Date.now());
}

async function readBodyWithCap(res: Response, maxBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return await res.text();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new AppError('VALIDATION', `Response exceeded ${maxBytes} byte limit`);
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

function extractTextFromHtml(html: string, url: string): { title: string; text: string } {
  const dom = new JSDOM(html, { url });
  const doc = dom.window.document;
  for (const el of doc.querySelectorAll('script, style, noscript')) {
    el.remove();
  }
  const article = new Readability(doc).parse();
  const rawTitle = article?.title || doc.title || url;
  const rawText = article?.textContent || doc.body?.textContent || '';
  const text = rawText
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title: rawTitle.trim(), text };
}

export function createScraper(options?: {
  dnsLookup?: DnsLookupFn;
  domainDelayMs?: number;
  respectRobots?: boolean;
  allowUnsafeLoopbackForTest?: boolean;
}): Scraper {
  const delayMs = options?.domainDelayMs ?? DEFAULT_DOMAIN_DELAY_MS;
  const respectRobots = options?.respectRobots ?? true;

  return {
    async fetchPage(rawUrl: string): Promise<Result<ScrapedPage, AppError>> {
      let currentUrl = rawUrl;
      let finalRes: Response | null = null;
      let finalUrl = rawUrl;

      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const valid = await validateScrapeUrl(currentUrl, {
          dnsLookup: options?.dnsLookup,
          allowUnsafeLoopbackForTest: options?.allowUnsafeLoopbackForTest,
        });
        if (!valid.ok) return valid;

        const target = valid.value;
        if (respectRobots) {
          const allowed = await checkRobotsAllowed(target, fetch);
          if (!allowed) {
            return err(new AppError('FORBIDDEN', `Blocked by robots.txt: ${target.pathname}`));
          }
        }

        await enforceDomainDelay(target.hostname, delayMs);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);
        let res: Response;
        try {
          res = await fetch(target.toString(), {
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': USER_AGENT,
              Accept: 'text/html,application/xhtml+xml,text/plain,application/json',
            },
          });
        } catch (error) {
          clearTimeout(timer);
          return err(
            new AppError(
              'UPSTREAM',
              error instanceof Error ? error.message : 'Fetch failed',
            ),
          );
        }
        clearTimeout(timer);

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (!location) {
            return err(new AppError('UPSTREAM', 'Redirect response missing Location header'));
          }
          if (hop === MAX_REDIRECTS) {
            return err(new AppError('UPSTREAM', 'Too many redirects'));
          }
          currentUrl = new URL(location, target).toString();
          continue;
        }

        finalRes = res;
        finalUrl = target.toString();
        break;
      }

      if (!finalRes) {
        return err(new AppError('UPSTREAM', 'Too many redirects'));
      }
      if (!finalRes.ok) {
        return err(new AppError('UPSTREAM', `Target returned HTTP ${finalRes.status}`));
      }

      const contentType = (finalRes.headers.get('content-type') ?? '').toLowerCase();
      if (!ALLOWED_CONTENT_TYPES.some((t) => contentType.includes(t))) {
        return err(new AppError('VALIDATION', `Unsupported Content-Type: ${contentType || 'none'}`));
      }

      let rawBody: string;
      try {
        rawBody = await readBodyWithCap(finalRes, MAX_SCRAPE_BYTES);
      } catch (error) {
        if (error instanceof AppError) return err(error);
        return err(new AppError('UPSTREAM', 'Failed reading response body'));
      }

      const isHtml = contentType.includes('html');
      const { title, text } = isHtml
        ? extractTextFromHtml(rawBody, finalUrl)
        : { title: finalUrl, text: rawBody.trim() };

      const contentHash = createHash('sha256').update(text).digest('hex');
      const sourceType = classifySourceType({ url: finalUrl, title, text });

      return ok({
        url: finalUrl,
        title,
        text,
        fetchedAt: new Date().toISOString(),
        contentHash,
        sourceType,
      });
    },
  };
}
