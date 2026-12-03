import type { ZodType } from 'zod';
import type { AppError } from '@/lib/errors';
import type { Result } from '@/lib/result';

export const EMBED_DIM = 768 as const;
export const MAX_LLM_INPUT_CHARS = 48_000 as const;
export const LLM_TIMEOUT_MS = 20_000 as const;

export type LlmProviderName = 'google' | 'fallback';

export interface LlmTelemetryContext {
  orgId: string;
  runId?: string;
  operation: string;
}

export interface LlmUsage {
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  model: string;
  provider: LlmProviderName;
}

export interface LlmGenerateObjectParams<T> {
  system?: string;
  prompt: string;
  schema: ZodType<T>;
  model?: string;
  temperature?: number;
  telemetry?: LlmTelemetryContext;
}

export interface LlmGenerateTextParams {
  system?: string;
  prompt: string;
  model?: string;
  temperature?: number;
  telemetry?: LlmTelemetryContext;
}

export interface LlmEmbedParams {
  text: string;
  model?: string;
  telemetry?: LlmTelemetryContext;
}

export interface LlmClient {
  generateObject<T>(params: LlmGenerateObjectParams<T>): Promise<Result<T, AppError>>;
  generateText(params: LlmGenerateTextParams): Promise<Result<string, AppError>>;
  embed(params: LlmEmbedParams): Promise<Result<number[], AppError>>;
}

export interface TruncateResult {
  text: string;
  truncated: boolean;
  originalLength: number;
}

export function truncateLlmInput(
  input: string,
  maxChars: number = MAX_LLM_INPUT_CHARS,
): TruncateResult {
  if (input.length <= maxChars) {
    return { text: input, truncated: false, originalLength: input.length };
  }
  const marker = '\n[TRUNCATED]';
  const sliceLen = Math.max(0, maxChars - marker.length);
  return {
    text: `${input.slice(0, sliceLen)}${marker}`,
    truncated: true,
    originalLength: input.length,
  };
}
