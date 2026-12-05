import type { AppError } from '@/lib/errors';
import type { Result } from '@/lib/result';

export type EnrichmentProviderName = 'hunter' | 'apollo' | 'clearbit' | 'prospeo';

export type EnrichmentStatus =
  | 'verified'
  | 'unverified'
  | 'not_found'
  | 'not_configured'
  | 'error';

export interface EnrichmentRequest {
  firstName?: string;
  lastName?: string;
  fullName?: string;
  domain: string;
  companyName?: string;
  linkedinUrl?: string | null;
}

export interface EnrichmentResult {
  provider: EnrichmentProviderName;
  status: EnrichmentStatus;
  email?: string | null;
  emailConfidence?: number | null;
  linkedinUrl?: string | null;
  title?: string | null;
  companyDomain?: string | null;
  hqLocation?: string | null;
}

export interface EnrichmentProvider {
  readonly name: EnrichmentProviderName;
  isConfigured(): boolean;
  enrich(req: EnrichmentRequest): Promise<Result<EnrichmentResult, AppError>>;
}
