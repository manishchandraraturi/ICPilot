import { describe, expect, it } from 'vitest';
import {
  cosineSimilarity,
  evaluateNegativeSignals,
  matchPersonToIcpPersonas,
  type DiscoveryCandidate,
  type NegativeSignalContext,
} from '@/lib/discovery';
import type { IcpFields } from '@/lib/icp/schema';

const sampleIcpFields: IcpFields = {
  industries: [
    {
      value: { name: 'Software Publishers', naics_code: '513210', sic_code: '7372' },
      confidence: 0.9,
      rationale: 'Core SaaS vertical',
      evidence: [],
    },
  ],
  headcount_tiers: [
    {
      value: { label: 'Mid-Market', min_employees: 50, max_employees: 500 },
      confidence: 0.85,
      rationale: 'Sweet spot',
      evidence: [],
    },
  ],
  revenue_bands: [
    {
      value: { label: 'Series B', min_arr_usd: 5_000_000, max_arr_usd: 50_000_000 },
      confidence: 0.8,
      rationale: 'Target ARR',
      evidence: [],
    },
  ],
  personas: [
    {
      value: {
        role_label: 'VP Engineering',
        titles: ['VP Engineering', 'Head of Engineering'],
        seniority: 'vp',
      },
      confidence: 0.9,
      rationale: 'Technical buyer',
      evidence: [],
    },
  ],
  trigger_events: [
    {
      value: { type: 'funding', description: 'Recent funding round', weight: 0.8 },
      confidence: 0.8,
      rationale: 'Growth signal',
      evidence: [],
    },
  ],
  geography: [
    {
      value: { region: 'North America', countries: ['United States', 'Canada'] },
      confidence: 0.95,
      rationale: 'Primary GTM region',
      evidence: [],
    },
  ],
};

function makeCandidate(overrides: Partial<DiscoveryCandidate> = {}): DiscoveryCandidate {
  return {
    company: 'Acme Cloud Inc',
    domain: 'acmecloud.example',
    industry: 'Software Publishers',
    naics: '513210',
    employee_count: 180,
    hq_location: 'Austin, TX',
    hq_country: 'United States',
    description: 'B2B cloud infrastructure software',
    company_source_url: 'https://acmecloud.example/about',
    company_quote: 'Acme Cloud Inc is a US software company with 180 employees based in Austin.',
    person: null,
    signal: null,
    ...overrides,
  };
}

function makeCtx(overrides: Partial<NegativeSignalContext> = {}): NegativeSignalContext {
  return {
    icpFields: sampleIcpFields,
    suppressedDomains: new Set(['blocked.example']),
    existingCustomerNames: new Set(['existing customer inc']),
    competitorNames: new Set(['rival corp']),
    ...overrides,
  };
}

describe('P7/7c negative-signal filter (DIS-05)', () => {
  it('excludes hiring freeze / layoff signals', () => {
    const res = evaluateNegativeSignals(
      makeCandidate({
        company_quote: 'Acme Cloud Inc announced a company-wide hiring freeze and layoffs.',
      }),
      makeCtx(),
    );
    expect(res.excluded).toBe(true);
    expect(res.reason).toContain('hiring freeze');
  });

  it('excludes accounts outside target geography', () => {
    const res = evaluateNegativeSignals(makeCandidate({ hq_country: 'Germany' }), makeCtx());
    expect(res.excluded).toBe(true);
    expect(res.reason).toContain('Germany');
  });

  it('excludes accounts outside ICP headcount tiers', () => {
    const res = evaluateNegativeSignals(makeCandidate({ employee_count: 15 }), makeCtx());
    expect(res.excluded).toBe(true);
    expect(res.reason).toContain('15');
  });

  it('excludes domains in suppression_list', () => {
    const res = evaluateNegativeSignals(makeCandidate({ domain: 'blocked.example' }), makeCtx());
    expect(res.excluded).toBe(true);
    expect(res.reason).toContain('suppression');
  });

  it('allows clean matching accounts', () => {
    const res = evaluateNegativeSignals(makeCandidate(), makeCtx());
    expect(res).toEqual({ excluded: false, reason: null });
  });
});

describe('P7/7c persona role matcher (DIS-04)', () => {
  it('matches Vice President of Engineering against VP Engineering persona', () => {
    const res = matchPersonToIcpPersonas(
      { title: 'Vice President of Engineering', seniority: 'vp' },
      sampleIcpFields.personas,
    );
    expect(res.matched).toBe(true);
    expect(res.matchedRoleLabel).toBe('VP Engineering');
    expect(res.score).toBeGreaterThanOrEqual(0.45);
  });

  it('NEGATIVE: rejects unrelated role Office Facilities Coordinator', () => {
    const res = matchPersonToIcpPersonas(
      { title: 'Office Facilities Coordinator', seniority: 'ic' },
      sampleIcpFields.personas,
    );
    expect(res.matched).toBe(false);
    expect(res.matchedRoleLabel).toBeNull();
  });

  it('computes safe cosineSimilarity for empty or mismatched vectors', () => {
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1, 0], [1])).toBe(0);
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1, 5);
  });
});
