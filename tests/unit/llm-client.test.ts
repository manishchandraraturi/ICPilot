import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  EMBED_DIM,
  MAX_LLM_INPUT_CHARS,
  createLlmClient,
  recordLlmTelemetry,
  truncateLlmInput,
} from '@/lib/llm';

let server: http.Server;
let baseUrl = '';
let mode: 'ok' | 'retry-503' | 'bad-json' | 'bad-dim' = 'ok';
let chatAttempts = 0;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      if (req.url === '/v1/chat/completions') {
        chatAttempts++;
        if (mode === 'retry-503' && chatAttempts === 1) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'temporary unavailable' }));
          return;
        }
        const content =
          mode === 'bad-json'
            ? '{not valid json'
            : body.includes('json_object')
              ? JSON.stringify({ company: 'Acme', score: 92 })
              : 'Hello from fallback';
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content } }],
            usage: { prompt_tokens: 12, completion_tokens: 8 },
          }),
        );
        return;
      }

      if (req.url === '/v1/embeddings') {
        const dim = mode === 'bad-dim' ? 128 : EMBED_DIM;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            data: [{ embedding: Array.from({ length: dim }, (_, i) => i * 0.001) }],
            usage: { prompt_tokens: 5 },
          }),
        );
        return;
      }

      res.writeHead(404);
      res.end();
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}/v1`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  mode = 'ok';
  chatAttempts = 0;
  delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  delete process.env.LLM_FALLBACK_BASE_URL;
  delete process.env.LLM_FALLBACK_API_KEY;
});

describe('LlmClient', () => {
  it('returns NOT_CONFIGURED when no provider keys are set', async () => {
    const client = createLlmClient();
    const res = await client.generateText({ prompt: 'hi' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('NOT_CONFIGURED');
    }
  });

  it('uses OpenAI-compatible fallback for generateObject, generateText, and 768-dim embed', async () => {
    process.env.LLM_FALLBACK_BASE_URL = baseUrl;
    process.env.LLM_FALLBACK_API_KEY = 'test-fallback-key';

    const client = createLlmClient();

    const objRes = await client.generateObject({
      prompt: 'Extract company',
      schema: z.object({ company: z.string(), score: z.number() }),
    });
    expect(objRes.ok).toBe(true);
    if (objRes.ok) {
      expect(objRes.value).toEqual({ company: 'Acme', score: 92 });
    }

    const txtRes = await client.generateText({ prompt: 'Say hi' });
    expect(txtRes.ok).toBe(true);
    if (txtRes.ok) {
      expect(txtRes.value).toBe('Hello from fallback');
    }

    const embRes = await client.embed({ text: 'ICP signal' });
    expect(embRes.ok).toBe(true);
    if (embRes.ok) {
      expect(embRes.value).toHaveLength(EMBED_DIM);
    }
  });

  it('retries once on 503 and succeeds', async () => {
    process.env.LLM_FALLBACK_BASE_URL = baseUrl;
    process.env.LLM_FALLBACK_API_KEY = 'test-fallback-key';
    mode = 'retry-503';

    const client = createLlmClient();
    const res = await client.generateText({ prompt: 'Retry please' });
    expect(res.ok).toBe(true);
    expect(chatAttempts).toBe(2);
  });

  it('returns VALIDATION error on invalid JSON in generateObject', async () => {
    process.env.LLM_FALLBACK_BASE_URL = baseUrl;
    process.env.LLM_FALLBACK_API_KEY = 'test-fallback-key';
    mode = 'bad-json';

    const client = createLlmClient();
    const res = await client.generateObject({
      prompt: 'Bad json',
      schema: z.object({ company: z.string() }),
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('VALIDATION');
    }
  });

  it('returns UPSTREAM error when embedding dimension mismatches 768', async () => {
    process.env.LLM_FALLBACK_BASE_URL = baseUrl;
    process.env.LLM_FALLBACK_API_KEY = 'test-fallback-key';
    mode = 'bad-dim';

    const client = createLlmClient();
    const res = await client.embed({ text: 'Wrong dim' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('UPSTREAM');
    }
  });

  it('truncates oversized input with [TRUNCATED] marker', () => {
    const oversized = 'a'.repeat(MAX_LLM_INPUT_CHARS + 500);
    const out = truncateLlmInput(oversized);
    expect(out.truncated).toBe(true);
    expect(out.text.length).toBeLessThanOrEqual(MAX_LLM_INPUT_CHARS);
    expect(out.text.endsWith('[TRUNCATED]')).toBe(true);
  });

  it('persists usage_events and agent_events via recordLlmTelemetry', async () => {
    const inserted: Array<{ table: unknown; values: Record<string, unknown> }> = [];
    const fakeDb = {
      insert: vi.fn((table: unknown) => ({
        values: vi.fn(async (values: Record<string, unknown>) => {
          inserted.push({ table, values });
        }),
      })),
    };

    await recordLlmTelemetry(
      {
        context: { orgId: 'org-1', runId: 'run-1', operation: 'test.op' },
        provider: 'fallback',
        model: 'gemini-2.5-flash',
        tokensIn: 100,
        tokensOut: 50,
        truncated: false,
        durationMs: 42,
      },
      fakeDb as never,
    );

    expect(inserted).toHaveLength(2);
    expect(inserted[0]?.values.eventName).toBe('llm_tokens');
    expect(inserted[0]?.values.quantity).toBe('150');
    expect(inserted[1]?.values.type).toBe('llm_usage');
  });
});
