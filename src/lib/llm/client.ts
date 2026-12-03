import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { embed as aiEmbed, generateObject as aiGenerateObject, generateText as aiGenerateText } from 'ai';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import { callFallbackChat, callFallbackEmbed, type FallbackConfig } from './fallback';
import { withTimeoutAndRetry } from './retry';
import { recordLlmTelemetry } from './telemetry';
import {
  EMBED_DIM,
  truncateLlmInput,
  type LlmClient,
  type LlmEmbedParams,
  type LlmGenerateObjectParams,
  type LlmGenerateTextParams,
} from './types';

function toAppError(error: unknown, fallbackMsg: string): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      return new AppError('UPSTREAM', `${fallbackMsg}: request timed out`, { cause: error });
    }
    return new AppError('UPSTREAM', `${fallbackMsg}: ${error.message}`, { cause: error });
  }
  return new AppError('UPSTREAM', fallbackMsg);
}

const DEFAULT_LLM_MODEL = 'gemini-2.5-flash';
const DEFAULT_EMBED_MODEL = 'text-embedding-004';

function getFallbackConfig(): FallbackConfig | null {
  const env = getServerEnv();
  if (!env.LLM_FALLBACK_BASE_URL || !env.LLM_FALLBACK_API_KEY) return null;
  return {
    baseUrl: env.LLM_FALLBACK_BASE_URL,
    apiKey: env.LLM_FALLBACK_API_KEY,
    model: env.LLM_MODEL ?? DEFAULT_LLM_MODEL,
    embedModel: env.EMBED_MODEL ?? DEFAULT_EMBED_MODEL,
  };
}

function getGoogleProvider() {
  const env = getServerEnv();
  if (!env.GOOGLE_GENERATIVE_AI_API_KEY) return null;
  return createGoogleGenerativeAI({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY });
}

export function createLlmClient(): LlmClient {
  return {
    async generateObject<T>(params: LlmGenerateObjectParams<T>): Promise<Result<T, AppError>> {
      const env = getServerEnv();
      const modelName = params.model ?? env.LLM_MODEL ?? DEFAULT_LLM_MODEL;
      const truncatedPrompt = truncateLlmInput(params.prompt);
      const started = Date.now();
      const google = getGoogleProvider();

      if (google) {
        try {
          const result = await withTimeoutAndRetry((signal) =>
            aiGenerateObject({
              model: google(modelName),
              system: params.system,
              prompt: truncatedPrompt.text,
              schema: params.schema,
              temperature: params.temperature ?? 0.2,
              abortSignal: signal,
            }),
          );
          await recordLlmTelemetry({
            context: params.telemetry,
            provider: 'google',
            model: modelName,
            tokensIn: result.usage?.inputTokens ?? 0,
            tokensOut: result.usage?.outputTokens ?? 0,
            truncated: truncatedPrompt.truncated,
            durationMs: Date.now() - started,
          });
          return ok(result.object);
        } catch (error) {
          return err(toAppError(error, 'LLM generateObject failed'));
        }
      }

      const fallback = getFallbackConfig();
      if (!fallback) {
        return err(new AppError('NOT_CONFIGURED', 'No LLM provider is configured'));
      }

      try {
        const res = await callFallbackChat(
          { ...fallback, model: modelName },
          {
            system: params.system,
            prompt: truncatedPrompt.text,
            temperature: params.temperature,
            jsonMode: true,
          },
        );
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(res.text);
        } catch (parseErr) {
          return err(
            new AppError('VALIDATION', 'Fallback LLM returned invalid JSON', { cause: parseErr }),
          );
        }
        const validated = params.schema.safeParse(parsedJson);
        if (!validated.success) {
          return err(
            new AppError('VALIDATION', 'Fallback LLM output failed schema validation', {
              details: { issues: validated.error.issues.map((i) => i.message) },
            }),
          );
        }
        await recordLlmTelemetry({
          context: params.telemetry,
          provider: 'fallback',
          model: modelName,
          tokensIn: res.tokensIn,
          tokensOut: res.tokensOut,
          truncated: truncatedPrompt.truncated,
          durationMs: Date.now() - started,
        });
        return ok(validated.data);
      } catch (error) {
        return err(toAppError(error, 'Fallback LLM generateObject failed'));
      }
    },

    async generateText(params: LlmGenerateTextParams): Promise<Result<string, AppError>> {
      const env = getServerEnv();
      const modelName = params.model ?? env.LLM_MODEL ?? DEFAULT_LLM_MODEL;
      const truncatedPrompt = truncateLlmInput(params.prompt);
      const started = Date.now();
      const google = getGoogleProvider();

      if (google) {
        try {
          const result = await withTimeoutAndRetry((signal) =>
            aiGenerateText({
              model: google(modelName),
              system: params.system,
              prompt: truncatedPrompt.text,
              temperature: params.temperature ?? 0.2,
              abortSignal: signal,
            }),
          );
          await recordLlmTelemetry({
            context: params.telemetry,
            provider: 'google',
            model: modelName,
            tokensIn: result.usage?.inputTokens ?? 0,
            tokensOut: result.usage?.outputTokens ?? 0,
            truncated: truncatedPrompt.truncated,
            durationMs: Date.now() - started,
          });
          return ok(result.text);
        } catch (error) {
          return err(toAppError(error, 'LLM generateText failed'));
        }
      }

      const fallback = getFallbackConfig();
      if (!fallback) {
        return err(new AppError('NOT_CONFIGURED', 'No LLM provider is configured'));
      }

      try {
        const res = await callFallbackChat(
          { ...fallback, model: modelName },
          {
            system: params.system,
            prompt: truncatedPrompt.text,
            temperature: params.temperature,
          },
        );
        await recordLlmTelemetry({
          context: params.telemetry,
          provider: 'fallback',
          model: modelName,
          tokensIn: res.tokensIn,
          tokensOut: res.tokensOut,
          truncated: truncatedPrompt.truncated,
          durationMs: Date.now() - started,
        });
        return ok(res.text);
      } catch (error) {
        return err(toAppError(error, 'Fallback LLM generateText failed'));
      }
    },

    async embed(params: LlmEmbedParams): Promise<Result<number[], AppError>> {
      const env = getServerEnv();
      const modelName = params.model ?? env.EMBED_MODEL ?? DEFAULT_EMBED_MODEL;
      const truncatedText = truncateLlmInput(params.text);
      const started = Date.now();
      const google = getGoogleProvider();

      if (google) {
        try {
          const result = await withTimeoutAndRetry((signal) =>
            aiEmbed({
              model: google.textEmbeddingModel(modelName),
              value: truncatedText.text,
              abortSignal: signal,
            }),
          );
          if (result.embedding.length !== EMBED_DIM) {
            return err(
              new AppError(
                'UPSTREAM',
                `Expected ${EMBED_DIM}-dim embedding, got ${result.embedding.length}`,
              ),
            );
          }
          await recordLlmTelemetry({
            context: params.telemetry,
            provider: 'google',
            model: modelName,
            tokensIn: result.usage?.tokens ?? 0,
            tokensOut: 0,
            truncated: truncatedText.truncated,
            durationMs: Date.now() - started,
          });
          return ok(result.embedding);
        } catch (error) {
          return err(toAppError(error, 'LLM embed failed'));
        }
      }

      const fallback = getFallbackConfig();
      if (!fallback) {
        return err(new AppError('NOT_CONFIGURED', 'No LLM provider is configured'));
      }

      try {
        const res = await callFallbackEmbed({ ...fallback, embedModel: modelName }, truncatedText.text);
        if (res.embedding.length !== EMBED_DIM) {
          return err(
            new AppError(
              'UPSTREAM',
              `Expected ${EMBED_DIM}-dim embedding, got ${res.embedding.length}`,
            ),
          );
        }
        await recordLlmTelemetry({
          context: params.telemetry,
          provider: 'fallback',
          model: modelName,
          tokensIn: res.tokensIn,
          tokensOut: 0,
          truncated: truncatedText.truncated,
          durationMs: Date.now() - started,
        });
        return ok(res.embedding);
      } catch (error) {
        return err(toAppError(error, 'Fallback LLM embed failed'));
      }
    },
  };
}
