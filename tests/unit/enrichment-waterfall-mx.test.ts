import { describe, expect, it, vi } from 'vitest';
import {
  runEnrichmentWaterfallForField,
  verifyEmailDomainMx,
  type EnrichmentProvider,
} from '@/lib/enrichment';

describe('P11/11c MX validation & enrichment waterfall', () => {
  it('verifyEmailDomainMx validates real MX and downgrades invalid-MX vendor emails', async () => {
    const valid = await verifyEmailDomainMx('priya@acme.example', {
      resolveMxFn: async () => [{ exchange: 'mx1.acme.example', priority: 10 }],
    });
    expect(valid.mxValid).toBe(true);
    expect(valid.domain).toBe('acme.example');

    const invalid = await verifyEmailDomainMx('nobody@nonexistent-madeup-domain-xyz.invalid', {
      resolveMxFn: async () => {
        throw new Error('queryMx ENOTFOUND');
      },
    });
    expect(invalid.mxValid).toBe(false);

    const fakeVendor: EnrichmentProvider = {
      name: 'hunter',
      isConfigured: () => true,
      enrich: async () => ({
        provider: 'hunter',
        field: 'email',
        status: 'verified',
        value: 'nobody@nonexistent-madeup-domain-xyz.invalid',
        confidence: 0.95,
        deliverability: 'deliverable',
      }),
    };

    const outcome = await runEnrichmentWaterfallForField({
      orgId: '',
      bypassCache: true,
      input: { domain: 'nonexistent-madeup-domain-xyz.invalid', fullName: 'Nobody' },
      field: 'email',
      providers: [fakeVendor],
      resolveMxFn: async () => {
        throw new Error('queryMx ENOTFOUND');
      },
    });

    expect(outcome.mxValid).toBe(false);
    expect(outcome.finalResult.status).toBe('unverified');
    expect(outcome.finalResult.deliverability).toBe('undeliverable');
  });

  it('stops early on verified and falls through on not_found', async () => {
    const apolloSpy = vi.fn(async () => ({
      provider: 'apollo' as const,
      field: 'linkedin' as const,
      status: 'verified' as const,
      value: 'https://www.linkedin.com/in/janedoe',
      confidence: 0.9,
    }));

    const hunter: EnrichmentProvider = {
      name: 'hunter',
      isConfigured: () => true,
      enrich: async () => ({
        provider: 'hunter',
        field: 'linkedin',
        status: 'verified',
        value: 'https://www.linkedin.com/in/janedoe',
        confidence: 0.95,
      }),
    };
    const apollo: EnrichmentProvider = {
      name: 'apollo',
      isConfigured: () => true,
      enrich: apolloSpy,
    };

    const earlyStop = await runEnrichmentWaterfallForField({
      orgId: '',
      bypassCache: true,
      input: { domain: 'acme.example', fullName: 'Jane Doe' },
      field: 'linkedin',
      providers: [hunter, apollo],
    });
    expect(earlyStop.finalResult.status).toBe('verified');
    expect(apolloSpy).not.toHaveBeenCalled();

    const hunterMiss: EnrichmentProvider = {
      name: 'hunter',
      isConfigured: () => true,
      enrich: async () => ({
        provider: 'hunter',
        field: 'linkedin',
        status: 'not_found',
        value: null,
        confidence: 0,
      }),
    };
    const fallthrough = await runEnrichmentWaterfallForField({
      orgId: '',
      bypassCache: true,
      input: { domain: 'acme.example', fullName: 'Jane Doe' },
      field: 'linkedin',
      providers: [hunterMiss, apollo],
    });
    expect(fallthrough.finalResult.status).toBe('verified');
    expect(apolloSpy).toHaveBeenCalledTimes(1);
  });
});
