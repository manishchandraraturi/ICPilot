import http from 'node:http';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntakeChat } from '@/components/features/intake';
import {
  EMPTY_INTAKE_DATA,
  intakeDataSchema,
  mergeIntakeData,
  runIntakeChatTurn,
} from '@/lib/intake';
import * as intakeService from '@/lib/intake/service';

let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/v1/chat/completions') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  extracted: {
                    product_name: 'ICPilot',
                    one_liner: null,
                    features: ['Citation-first discovery'],
                    capabilities: ['Graph reasoning'],
                    constraints: ['EU GDPR'],
                    reference_customers: [],
                    pricing: {
                      model: null,
                      tiers: [],
                      acv_min: null,
                      acv_max: null,
                      currency: 'USD',
                    },
                    geography_notes: null,
                  },
                  assistant_reply:
                    'Captured ICPilot features and constraints. What is your pricing model?',
                }),
              },
            },
          ],
          usage: { prompt_tokens: 40, completion_tokens: 30 },
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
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
  vi.unstubAllEnvs();
  vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', '');
  vi.stubEnv('LLM_FALLBACK_BASE_URL', '');
  vi.stubEnv('LLM_FALLBACK_API_KEY', '');
  vi.restoreAllMocks();
});

describe('P4/4b intake chat, merge, and extraction', () => {
  it('mergeIntakeData preserves existing non-null scalars and deduplicates arrays', () => {
    const current = intakeDataSchema.parse({
      product_name: 'ICPilot',
      one_liner: 'AI GTM Engine',
      features: ['ICP Engine'],
    });
    const incoming = intakeDataSchema.parse({
      features: ['icp engine', 'Warm Intros'],
      pricing: { model: 'Seat', tiers: ['Pro'], acv_min: 12000, acv_max: 48000 },
    });

    const merged = mergeIntakeData(current, incoming);
    expect(merged.product_name).toBe('ICPilot');
    expect(merged.one_liner).toBe('AI GTM Engine');
    expect(merged.features).toEqual(['ICP Engine', 'Warm Intros']);
    expect(merged.pricing.model).toBe('Seat');
  });

  it('extracts stated fields via local HTTP LLM and keeps unmentioned fields null/[] (no guessing)', async () => {
    vi.stubEnv('LLM_FALLBACK_BASE_URL', baseUrl);
    vi.stubEnv('LLM_FALLBACK_API_KEY', 'test-key');

    vi.spyOn(intakeService, 'getOrCreateActiveIntake').mockResolvedValue({
      ok: true,
      value: {
        productId: 'prod-1',
        intakeId: 'int-1',
        orgId: 'org-1',
        isDemo: false,
        data: EMPTY_INTAKE_DATA,
        missingFields: ['product_name', 'one_liner'],
        completeness: 0,
        updatedAt: '2026-12-04T00:00:00.000Z',
      },
    });
    vi.spyOn(intakeService, 'listIntakeMessages').mockResolvedValue({ ok: true, value: [] });
    vi.spyOn(intakeService, 'saveIntakeForm').mockImplementation(async ({ data }) => ({
      ok: true,
      value: {
        productId: 'prod-1',
        intakeId: 'int-1',
        orgId: 'org-1',
        isDemo: false,
        data,
        missingFields: ['one_liner', 'reference_customers', 'pricing.model', 'pricing.acv_range'],
        completeness: 0.5,
        updatedAt: '2026-12-04T00:01:00.000Z',
      },
    }));
    vi.spyOn(intakeService, 'appendIntakeMessage').mockImplementation(async (args) => ({
      ok: true,
      value: {
        id: `msg-${args.role}`,
        orgId: args.orgId,
        intakeId: args.intakeId,
        role: args.role,
        content: args.content,
        createdAt: '2026-12-04T00:01:00.000Z',
      },
    }));

    const res = await runIntakeChatTurn({
      orgId: 'org-1',
      userMessage: 'We built ICPilot with citation-first discovery and EU GDPR support.',
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.record.data.product_name).toBe('ICPilot');
      expect(res.value.record.data.pricing.model).toBeNull();
      expect(res.value.record.data.pricing.acv_min).toBeNull();
      expect(res.value.record.data.reference_customers).toEqual([]);
      expect(res.value.assistantMessage.content).toContain('pricing model');
    }
  });

  it('returns NOT_CONFIGURED cleanly when no LLM provider is configured', async () => {
    vi.spyOn(intakeService, 'getOrCreateActiveIntake').mockResolvedValue({
      ok: true,
      value: {
        productId: 'prod-1',
        intakeId: 'int-1',
        orgId: 'org-1',
        isDemo: false,
        data: EMPTY_INTAKE_DATA,
        missingFields: ['product_name'],
        completeness: 0,
        updatedAt: '2026-12-04T00:00:00.000Z',
      },
    });
    vi.spyOn(intakeService, 'listIntakeMessages').mockResolvedValue({ ok: true, value: [] });

    const res = await runIntakeChatTurn({
      orgId: 'org-1',
      userMessage: 'Hello',
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('NOT_CONFIGURED');
    }
  });

  it('renders IntakeChat with messages and Send button', () => {
    const html = renderToStaticMarkup(
      <IntakeChat
        messages={[
          {
            id: 'm1',
            orgId: 'org-1',
            intakeId: 'int-1',
            role: 'user',
            content: 'We sell to RevOps teams.',
            createdAt: '2026-12-04T00:00:00.000Z',
          },
        ]}
        onSend={() => {}}
      />,
    );
    expect(html).toContain('Product Intake Chat');
    expect(html).toContain('We sell to RevOps teams.');
    expect(html).toContain('Send');
  });
});
