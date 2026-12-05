import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import {
  normalizeLinkedinProfileUrl,
  splitPersonName,
  type EnrichmentField,
  type EnrichmentInput,
  type EnrichmentProvider,
  type EnrichmentProviderResult,
} from './types';

const ProspeoEmailSchema = z
  .object({
    error: z.boolean().optional(),
    response: z
      .object({
        email: z.string().email().nullable().optional(),
        email_status: z.string().nullable().optional(),
        linkedin_url: z.string().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

export function createProspeoProvider(opts?: {
  apiKey?: string;
  baseUrl?: string;
}): EnrichmentProvider {
  const baseUrl = opts?.baseUrl ?? 'https://api.prospeo.io';
  const resolveKey = () => opts?.apiKey ?? getServerEnv().PROSPEO_API_KEY ?? '';

  return {
    name: 'prospeo',
    isConfigured() {
      return Boolean(resolveKey());
    },
    async enrich(input: EnrichmentInput, field: EnrichmentField): Promise<EnrichmentProviderResult> {
      const apiKey = resolveKey();
      if (!apiKey) {
        return { provider: 'prospeo', field, status: 'not_configured', value: null, confidence: 0 };
      }

      if (field === 'domain' || field === 'hq') {
        return { provider: 'prospeo', field, status: 'not_found', value: null, confidence: 0 };
      }

      const { firstName, lastName } = splitPersonName(
        input.fullName,
        input.firstName,
        input.lastName,
      );
      if (!input.domain || !firstName || !lastName) {
        return { provider: 'prospeo', field, status: 'not_found', value: null, confidence: 0 };
      }

      try {
        const res = await fetch(`${baseUrl}/email-finder`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-KEY': apiKey,
          },
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastName,
            company: input.domain,
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) {
          return {
            provider: 'prospeo',
            field,
            status: 'error',
            value: null,
            confidence: 0,
            errorMessage: `Prospeo HTTP ${res.status}`,
          };
        }
        const parsed = ProspeoEmailSchema.safeParse(await res.json());
        const r = parsed.success ? parsed.data.response : null;
        if (!r) {
          return { provider: 'prospeo', field, status: 'not_found', value: null, confidence: 0 };
        }
        if (field === 'linkedin') {
          const url = normalizeLinkedinProfileUrl(r.linkedin_url);
          return url
            ? { provider: 'prospeo', field, status: 'verified', value: url, confidence: 0.85 }
            : { provider: 'prospeo', field, status: 'not_found', value: null, confidence: 0 };
        }
        if (!r.email) {
          return { provider: 'prospeo', field, status: 'not_found', value: null, confidence: 0 };
        }
        const status = r.email_status === 'VALID' ? 'verified' : 'unverified';
        return {
          provider: 'prospeo',
          field,
          status,
          value: r.email,
          confidence: status === 'verified' ? 0.9 : 0.5,
          deliverability: status === 'verified' ? 'deliverable' : 'unknown',
        };
      } catch (error) {
        return {
          provider: 'prospeo',
          field,
          status: 'error',
          value: null,
          confidence: 0,
          errorMessage: String(error),
        };
      }
    },
  };
}
