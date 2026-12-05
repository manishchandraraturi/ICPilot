import type { ServerEnv } from '@/lib/env';
import { getServerEnv } from '@/lib/env';
import { createApolloProvider } from './apollo';
import { createClearbitProvider } from './clearbit';
import { createHunterProvider } from './hunter';
import { createProspeoProvider } from './prospeo';
import type { EnrichmentProvider, EnrichmentProviderName } from './types';

export function getEnrichmentProviders(): EnrichmentProvider[] {
  return [
    createHunterProvider(),
    createApolloProvider(),
    createClearbitProvider(),
    createProspeoProvider(),
  ];
}

export function getEnrichmentProviderStatuses(
  envOverride?: Partial<ServerEnv>,
): Record<EnrichmentProviderName, 'configured' | 'not_configured'> {
  const env = envOverride ?? getServerEnv();
  return {
    hunter: env.HUNTER_API_KEY ? 'configured' : 'not_configured',
    apollo: env.APOLLO_API_KEY ? 'configured' : 'not_configured',
    clearbit: env.CLEARBIT_API_KEY ? 'configured' : 'not_configured',
    prospeo: env.PROSPEO_API_KEY ? 'configured' : 'not_configured',
  };
}
