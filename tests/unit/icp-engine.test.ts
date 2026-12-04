import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeIcpFieldConfidence,
  generateIcpVersion,
  icpFieldsSchema,
  isValidNaicsCode,
  isValidSicCode,
} from '@/lib/icp';
import * as intakeService from '@/lib/intake/service';

let server: http.Server;
let baseUrl = '';
let llmMode: 'valid' | 'bad-naics' = 'valid';

const VALID_RAW_ICP = {
  industries: [
    {
      value: { name: 'B2B SaaS', naics_code: '513210', sic_code: '7372' },
      rationale: 'Product targets B2B software teams',
      specificity: 'concrete',
      evidence: [{ kind: 'intake', ref: 'features', quote: 'Citation-first discovery' }],
    },
  ],
  headcount_tiers: [
    {
      value: { label: 'Mid-Market', min_employees: 50, max_employees: 500 },
      rationale: 'Reference customer size',
      specificity: 'concrete',
      evidence: [{ kind: 'intake', ref: 'reference_customers', quote: 'Northstar Ops' }],
    },
  ],
  revenue_bands: [
    {
      value: { label: '$5M-$50M ARR', min_arr_usd: 5_000_000, max_arr_usd: 50_000_000 },
      rationale: 'Matches ACV range',
      specificity: 'broad',
      evidence: [],
    },
  ],
  personas: [
    {
      value: { role_label: 'VP Sales', titles: ['VP of Sales'], seniority: 'vp' },
      rationale: 'Primary GTM buyer',
      specificity: 'concrete',
      evidence: [{ kind: 'intake', ref: 'one_liner', quote: 'AI GTM platform' }],
    },
  ],
  trigger_events: [
    {
      value: { type: 'exec_hire', description: 'New CRO or VP Sales hired', weight: 0.85 },
      rationale: 'High buying intent',
      specificity: 'concrete',
      evidence: [{ kind: 'intake', ref: 'features', quote: 'Graph Reasoning' }],
    },
  ],
  geography: [
    {
      value: { region: 'North America', countries: ['US', 'CA'] },
      rationale: 'Stated in geography_notes',
      specificity: 'concrete',
      evidence: [{ kind: 'intake', ref: 'geography_notes', quote: 'US & EU' }],
    },
  ],
};

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/v1/chat/completions') {
      const payload =
        llmMode === 'bad-naics'
          ? {
              ...VALID_RAW_ICP,
              industries: [
                {
                  ...VALID_RAW_ICP.industries[0],
                  value: { name: 'Fake', naics_code: '999999', sic_code: '7372' },
                },
              ],
            }
          : VALID_RAW_ICP;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(payload) } }],
          usage: { prompt_tokens: 50, completion_tokens: 40 },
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
  llmMode = 'valid';
  delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  delete process.env.LLM_FALLBACK_BASE_URL;
  delete process.env.LLM_FALLBACK_API_KEY;
  vi.restoreAllMocks();
});

describe('P5/5a ICP engine: NAICS/SIC, confidence rubric, and generator', () => {
  it('validates official NAICS/SIC codes and rejects invented codes', () => {
    expect(isValidNaicsCode('513210')).toBe(true);
    expect(isValidSicCode('7372')).toBe(true);
    expect(isValidNaicsCode('999999')).toBe(false);
    expect(isValidSicCode('0000')).toBe(false);

    const badSchema = icpFieldsSchema.safeParse({
      ...VALID_RAW_ICP,
      industries: [
        {
          value: { name: 'Fake', naics_code: '999999', sic_code: '0000' },
          confidence: 0.5,
          rationale: 'bad',
          evidence: [],
        },
      ],
    });
    expect(badSchema.success).toBe(false);
  });

  it('computes deterministic confidence rubric and caps at 0.30 when no verified evidence exists', () => {
    const corpus = ['We sell Citation-first discovery to B2B SaaS teams.'];
    const high = computeIcpFieldConfidence({
      evidence: [
        { kind: 'intake', ref: 'f1', quote: 'Citation-first discovery' },
        { kind: 'source', ref: 's1', quote: 'B2B SaaS teams' },
        { kind: 'intake', ref: 'f2', quote: 'We sell' },
      ],
      corpusTexts: corpus,
      specificity: 'concrete',
      userConfirmed: true,
    });
    expect(high).toBe(1);

    const fabricated = computeIcpFieldConfidence({
      evidence: [{ kind: 'intake', ref: 'f1', quote: 'This quote is not in corpus' }],
      corpusTexts: corpus,
      specificity: 'concrete',
      userConfirmed: true,
    });
    expect(fabricated).toBe(0.3);

    const empty = computeIcpFieldConfidence({
      evidence: [],
      corpusTexts: corpus,
      specificity: 'vague',
      userConfirmed: false,
    });
    expect(empty).toBe(0.04);
  });

  it('rejects ICP generation when intake completeness < 0.70', async () => {
    vi.spyOn(intakeService, 'getOrCreateActiveIntake').mockResolvedValue({
      ok: true,
      value: {
        productId: 'prod-1',
        intakeId: 'int-1',
        orgId: 'org-1',
        isDemo: false,
        data: {
          product_name: 'ICPilot',
          one_liner: null,
          features: [],
          capabilities: [],
          constraints: [],
          reference_customers: [],
          pricing: { model: null, tiers: [], acv_min: null, acv_max: null, currency: 'USD' },
          geography_notes: null,
        },
        missingFields: ['one_liner', 'features'],
        completeness: 0.25,
        updatedAt: '2026-12-04T00:00:00.000Z',
      },
    });

    const res = await generateIcpVersion({ orgId: 'org-1' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('VALIDATION');
    }
  });

  it('rejects unlisted NAICS code returned by LLM', async () => {
    process.env.LLM_FALLBACK_BASE_URL = baseUrl;
    process.env.LLM_FALLBACK_API_KEY = 'test-key';
    llmMode = 'bad-naics';

    vi.spyOn(intakeService, 'getOrCreateActiveIntake').mockResolvedValue({
      ok: true,
      value: {
        productId: 'prod-1',
        intakeId: 'int-1',
        orgId: 'org-1',
        isDemo: false,
        data: {
          product_name: 'ICPilot',
          one_liner: 'AI GTM platform',
          features: ['Citation-first discovery', 'Graph Reasoning'],
          capabilities: ['Enrichment'],
          constraints: ['EU GDPR'],
          reference_customers: [{ name: 'Northstar Ops', industry: null, size: null, outcome: '2x' }],
          pricing: { model: 'Seat', tiers: [], acv_min: 12000, acv_max: 48000, currency: 'USD' },
          geography_notes: 'US & EU',
        },
        missingFields: [],
        completeness: 1,
        updatedAt: '2026-12-04T00:00:00.000Z',
      },
    });
    vi.spyOn(intakeService, 'listIntakeMessages').mockResolvedValue({ ok: true, value: [] });

    const res = await generateIcpVersion({ orgId: 'org-1' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('VALIDATION');
    }
  });
});
