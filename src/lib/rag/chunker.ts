import { AppError } from '@/lib/errors';

export const DEFAULT_CHUNK_TOKENS = 800 as const;
export const DEFAULT_OVERLAP_TOKENS = 100 as const;
export const APPROX_CHARS_PER_TOKEN = 4 as const;

export interface TextChunk {
  chunkIndex: number;
  text: string;
}

export function chunkText(
  text: string,
  opts?: { chunkTokens?: number; overlapTokens?: number },
): TextChunk[] {
  const chunkTokens = opts?.chunkTokens ?? DEFAULT_CHUNK_TOKENS;
  const overlapTokens = opts?.overlapTokens ?? DEFAULT_OVERLAP_TOKENS;

  if (chunkTokens <= 0 || overlapTokens < 0 || overlapTokens >= chunkTokens) {
    throw new AppError(
      'VALIDATION',
      'chunkTokens must be > 0 and 0 <= overlapTokens < chunkTokens',
    );
  }

  const normalized = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!normalized) return [];

  const chunkChars = chunkTokens * APPROX_CHARS_PER_TOKEN;
  const stepChars = (chunkTokens - overlapTokens) * APPROX_CHARS_PER_TOKEN;
  const chunks: TextChunk[] = [];
  let start = 0;
  let chunkIndex = 0;

  while (start < normalized.length) {
    let end = Math.min(normalized.length, start + chunkChars);
    if (end < normalized.length) {
      const minSnap = start + Math.floor(chunkChars * 0.85);
      const lastSpace = normalized.lastIndexOf(' ', end);
      if (lastSpace > minSnap) {
        end = lastSpace;
      }
    }
    const slice = normalized.slice(start, end).trim();
    if (slice) {
      chunks.push({ chunkIndex, text: slice });
      chunkIndex++;
    }
    if (end >= normalized.length) break;
    start = Math.max(start + 1, end - overlapTokens * APPROX_CHARS_PER_TOKEN);
    if (start >= end) start = start + stepChars;
  }

  return chunks;
}
