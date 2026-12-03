import { AppError } from '@/lib/errors';
import { withTimeoutAndRetry } from './retry';

export interface FallbackConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  embedModel: string;
}

export interface FallbackTextResult {
  text: string;
  tokensIn: number;
  tokensOut: number;
}

export interface FallbackEmbedResult {
  embedding: number[];
  tokensIn: number;
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

interface EmbeddingsResponse {
  data?: Array<{ embedding?: number[] }>;
  usage?: { prompt_tokens?: number };
}

async function postJson<T>(
  url: string,
  apiKey: string,
  body: Record<string, unknown>,
  signal: AbortSignal,
): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const code = res.status === 429 ? 'RATE_LIMITED' : res.status >= 500 ? 'UPSTREAM' : 'INTERNAL';
    throw new AppError(code, `Fallback LLM HTTP ${res.status}`, {
      details: { status: res.status },
    });
  }

  return (await res.json()) as T;
}

export async function callFallbackChat(
  config: FallbackConfig,
  params: { system?: string; prompt: string; temperature?: number; jsonMode?: boolean },
): Promise<FallbackTextResult> {
  const base = config.baseUrl.replace(/\/+$/, '');
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (params.system) {
    messages.push({ role: 'system', content: params.system });
  }
  messages.push({ role: 'user', content: params.prompt });

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: params.temperature ?? 0.2,
  };
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const data = await withTimeoutAndRetry((signal) =>
    postJson<ChatCompletionResponse>(`${base}/chat/completions`, config.apiKey, body, signal),
  );
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text) {
    throw new AppError('UPSTREAM', 'Fallback LLM returned empty completion');
  }

  return {
    text,
    tokensIn: data.usage?.prompt_tokens ?? 0,
    tokensOut: data.usage?.completion_tokens ?? 0,
  };
}

export async function callFallbackEmbed(
  config: FallbackConfig,
  text: string,
): Promise<FallbackEmbedResult> {
  const base = config.baseUrl.replace(/\/+$/, '');
  const data = await withTimeoutAndRetry((signal) =>
    postJson<EmbeddingsResponse>(
      `${base}/embeddings`,
      config.apiKey,
      { model: config.embedModel, input: text },
      signal,
    ),
  );
  const embedding = data.data?.[0]?.embedding;
  if (!Array.isArray(embedding)) {
    throw new AppError('UPSTREAM', 'Fallback embedding response missing vector');
  }
  return {
    embedding,
    tokensIn: data.usage?.prompt_tokens ?? 0,
  };
}
