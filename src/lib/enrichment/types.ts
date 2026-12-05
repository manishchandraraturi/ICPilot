export const ENRICHMENT_PROVIDER_NAMES = [
  'hunter',
  'apollo',
  'clearbit',
  'prospeo',
] as const;

export type EnrichmentProviderName = (typeof ENRICHMENT_PROVIDER_NAMES)[number];

export type EnrichmentStatus =
  | 'verified'
  | 'unverified'
  | 'risky'
  | 'not_found'
  | 'not_configured'
  | 'error';

export type EnrichmentField = 'email' | 'linkedin' | 'domain' | 'hq';

export interface EnrichmentInput {
  leadId?: string;
  personId?: string;
  companyId?: string;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  companyName?: string | null;
  domain?: string | null;
  linkedinUrl?: string | null;
}

export interface EnrichmentProviderResult {
  provider: EnrichmentProviderName;
  field: EnrichmentField;
  status: EnrichmentStatus;
  value: string | null;
  confidence: number;
  deliverability?: 'deliverable' | 'risky' | 'undeliverable' | 'unknown';
  rawPayload?: Record<string, unknown>;
  errorMessage?: string;
}

export interface EnrichmentProvider {
  readonly name: EnrichmentProviderName;
  isConfigured(): boolean;
  enrich(input: EnrichmentInput, field: EnrichmentField): Promise<EnrichmentProviderResult>;
}

export function splitPersonName(
  fullName?: string | null,
  firstName?: string | null,
  lastName?: string | null,
): { firstName: string | null; lastName: string | null } {
  if (firstName?.trim() && lastName?.trim()) {
    return { firstName: firstName.trim(), lastName: lastName.trim() };
  }
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) {
    return { firstName: firstName?.trim() || parts[0] || null, lastName: lastName?.trim() || null };
  }
  return {
    firstName: parts[0] ?? null,
    lastName: parts.slice(1).join(' '),
  };
}

export function normalizeLinkedinProfileUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\/(www\.)?linkedin\.com\/in\/[A-Za-z0-9_%\-/?=&]+$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}
