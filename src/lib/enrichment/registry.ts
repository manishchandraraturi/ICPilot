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

export function getEnrichmentProviderStatuses(): Record<
  EnrichmentProviderName,
  'configured' | 'not_configured'
> {
  const providers = getEnrichmentProviders();
  return {
    hunter: providers[0]?.isConfigured() ? 'configured' : 'not_configured',
    apollo: providers[1]?.isConfigured() ? 'configured' : 'not_configured',
    clearbit: providers[2]?.isConfigured() ? 'configured' : 'not_configured',
    prospeo: providers[3]?.isConfigured() ? 'configured' : 'not_configured',
  };
}
