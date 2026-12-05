import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import {
  normalizeLinkedinProfileUrl,
  type EnrichmentField,
  type EnrichmentInput,
  type EnrichmentProvider,
  type EnrichmentProviderResult,
} from './types';

const ClearbitCompanySchema = z
  .object({
    domain: z.string().nullable().optional(),
    geo: z
      .object({
        city: z.string().nullable().optional(),
        stateCode: z.string().nullable().optional(),
        country: z.string().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

const ClearbitPersonSchema = z
  .object({
    email: z.string().email().nullable().optional(),
    linkedin: z
      .object({ handle: z.string().nullable().optional() })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

export function createClearbitProvider(opts?: {
  apiKey?: string;
  baseUrl?: string;
}): EnrichmentProvider {
  const baseUrl = opts?.baseUrl ?? 'https://company.clearbit.com';
  const resolveKey = () => opts?.apiKey ?? getServerEnv().CLEARBIT_API_KEY ?? '';

  return {
    name: 'clearbit',
    isConfigured() {
      return Boolean(resolveKey());
    },
    async enrich(input: EnrichmentInput, field: EnrichmentField): Promise<EnrichmentProviderResult> {
      const apiKey = resolveKey();
      if (!apiKey) {
        return { provider: 'clearbit', field, status: 'not_configured', value: null, confidence: 0 };
      }

      if (!input.domain) {
        return { provider: 'clearbit', field, status: 'not_found', value: null, confidence: 0 };
      }

      try {
        if (field === 'domain' || field === 'hq') {
          const qs = new URLSearchParams({ domain: input.domain });
          const res = await fetch(`${baseUrl}/v2/companies/find?${qs.toString()}`, {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(15000),
          });
          if (!res.ok) {
            return {
              provider: 'clearbit',
              field,
              status: res.status === 404 ? 'not_found' : 'error',
              value: null,
              confidence: 0,
              errorMessage: res.status === 404 ? undefined : `Clearbit HTTP ${res.status}`,
            };
          }
          const parsed = ClearbitCompanySchema.safeParse(await res.json());
          const d = parsed.success ? parsed.data : null;
          const val =
            field === 'domain'
              ? d?.domain ?? null
              : [d?.geo?.city, d?.geo?.stateCode, d?.geo?.country].filter(Boolean).join(', ') || null;
          return val
            ? { provider: 'clearbit', field, status: 'verified', value: val, confidence: 0.9 }
            : { provider: 'clearbit', field, status: 'not_found', value: null, confidence: 0 };
        }

        const qs = new URLSearchParams({ domain: input.domain });
        if (input.fullName) qs.set('name', input.fullName);
        const res = await fetch(`${baseUrl}/v2/people/find?${qs.toString()}`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) {
          return {
            provider: 'clearbit',
            field,
            status: res.status === 404 ? 'not_found' : 'error',
            value: null,
            confidence: 0,
            errorMessage: res.status === 404 ? undefined : `Clearbit HTTP ${res.status}`,
          };
        }
        const parsed = ClearbitPersonSchema.safeParse(await res.json());
        const p = parsed.success ? parsed.data : null;
        if (field === 'linkedin') {
          const handle = p?.linkedin?.handle;
          const url = handle
            ? normalizeLinkedinProfileUrl(
                handle.startsWith('http') ? handle : `https://www.linkedin.com/in/${handle}`,
              )
            : null;
          return url
            ? { provider: 'clearbit', field, status: 'verified', value: url, confidence: 0.88 }
            : { provider: 'clearbit', field, status: 'not_found', value: null, confidence: 0 };
        }
        return p?.email
          ? {
              provider: 'clearbit',
              field,
              status: 'unverified',
              value: p.email,
              confidence: 0.65,
              deliverability: 'unknown',
            }
          : { provider: 'clearbit', field, status: 'not_found', value: null, confidence: 0 };
      } catch (error) {
        return {
          provider: 'clearbit',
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
