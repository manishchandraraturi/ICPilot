import { verifyEmailDomainMx, type MxResolverFn } from './mx';
import { getEnrichmentProviders } from './registry';
import type {
  EnrichmentField,
  EnrichmentInput,
  EnrichmentProvider,
  EnrichmentProviderName,
  EnrichmentProviderResult,
} from './types';

export const DEFAULT_WATERFALL_ORDER: ReadonlyArray<EnrichmentProviderName> = [
  'hunter',
  'apollo',
  'clearbit',
  'prospeo',
];

export interface WaterfallFieldOutcome {
  field: EnrichmentField;
  finalResult: EnrichmentProviderResult;
  mxValid: boolean | null;
  cached: boolean;
  attempts: EnrichmentProviderResult[];
}

const STATUS_RANK: Record<EnrichmentProviderResult['status'], number> = {
  verified: 5,
  risky: 4,
  unverified: 3,
  not_found: 2,
  error: 1,
  not_configured: 0,
};

function pickBestResult(
  attempts: EnrichmentProviderResult[],
  field: EnrichmentField,
): EnrichmentProviderResult {
  let best: EnrichmentProviderResult = {
    provider: 'hunter',
    field,
    status: 'not_configured',
    value: null,
    confidence: 0,
  };
  for (const item of attempts) {
    if (STATUS_RANK[item.status] > STATUS_RANK[best.status]) {
      best = item;
    }
  }
  return best;
}

export async function runEnrichmentWaterfallForField(args: {
  orgId: string;
  input: EnrichmentInput;
  field: EnrichmentField;
  providers?: ReadonlyArray<EnrichmentProvider>;
  providerOrder?: ReadonlyArray<EnrichmentProviderName>;
  resolveMxFn?: MxResolverFn;
  bypassCache?: boolean;
}): Promise<WaterfallFieldOutcome> {
  const order = args.providerOrder ?? DEFAULT_WATERFALL_ORDER;
  const allProviders = args.providers ?? getEnrichmentProviders();
  const byName = new Map(allProviders.map((p) => [p.name, p]));
  const ordered = order
    .map((name) => byName.get(name))
    .filter((p): p is EnrichmentProvider => p !== undefined);

  const attempts: EnrichmentProviderResult[] = [];
  let mxValid: boolean | null = null;

  for (const provider of ordered) {
    if (!provider.isConfigured()) {
      attempts.push({
        provider: provider.name,
        field: args.field,
        status: 'not_configured',
        value: null,
        confidence: 0,
      });
      continue;
    }

    let res = await provider.enrich(args.input, args.field);
    if (args.field === 'email' && res.value) {
      const mx = await verifyEmailDomainMx(res.value, { resolveMxFn: args.resolveMxFn });
      mxValid = mx.mxValid;
      if (!mx.mxValid) {
        res = {
          ...res,
          status: 'unverified',
          deliverability: 'undeliverable',
          confidence: Math.min(res.confidence, 0.25),
        };
      }
    }

    attempts.push(res);
    if (res.status === 'verified') {
      break;
    }
  }

  const finalResult = pickBestResult(attempts, args.field);

  return {
    field: args.field,
    finalResult,
    mxValid,
    cached: false,
    attempts,
  };
}
