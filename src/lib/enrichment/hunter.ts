import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import {
  splitPersonName,
  type EnrichmentField,
  type EnrichmentInput,
  type EnrichmentProvider,
  type EnrichmentProviderResult,
} from './types';

const HunterEmailSchema = z
  .object({
    data: z
      .object({
        email: z.string().email().nullable().optional(),
        score: z.number().min(0).max(100).nullable().optional(),
        verification: z.object({ status: z.string().nullable().optional() }).passthrough().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

const HunterDomainSchema = z
  .object({
    data: z
      .object({
        domain: z.string().nullable().optional(),
        city: z.string().nullable().optional(),
        state: z.string().nullable().optional(),
        country: z.string().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

function sanitizeKey(msg: string, apiKey: string): string {
  return apiKey ? msg.split(apiKey).join('[REDACTED]') : msg;
}

export function createHunterProvider(opts?: {
  apiKey?: string;
  baseUrl?: string;
}): EnrichmentProvider {
  const baseUrl = opts?.baseUrl ?? 'https://api.hunter.io';
  const resolveKey = () => opts?.apiKey ?? getServerEnv().HUNTER_API_KEY ?? '';

  return {
    name: 'hunter',
    isConfigured() {
      return Boolean(resolveKey());
    },
    async enrich(input: EnrichmentInput, field: EnrichmentField): Promise<EnrichmentProviderResult> {
      const apiKey = resolveKey();
      if (!apiKey) {
        return { provider: 'hunter', field, status: 'not_configured', value: null, confidence: 0 };
      }

      if (field === 'linkedin') {
        return { provider: 'hunter', field, status: 'not_found', value: null, confidence: 0 };
      }

      if (!input.domain) {
        return { provider: 'hunter', field, status: 'not_found', value: null, confidence: 0 };
      }

      try {
        if (field === 'email') {
          const { firstName, lastName } = splitPersonName(
            input.fullName,
            input.firstName,
            input.lastName,
          );
          if (!firstName || !lastName) {
            return { provider: 'hunter', field, status: 'not_found', value: null, confidence: 0 };
          }
          const qs = new URLSearchParams({
            domain: input.domain,
            first_name: firstName,
            last_name: lastName,
            api_key: apiKey,
          });
          const res = await fetch(`${baseUrl}/v2/email-finder?${qs.toString()}`, {
            signal: AbortSignal.timeout(15000),
          });
          if (!res.ok) {
            return {
              provider: 'hunter',
              field,
              status: 'error',
              value: null,
              confidence: 0,
              errorMessage: `Hunter HTTP ${res.status}`,
            };
          }
          const parsed = HunterEmailSchema.safeParse(await res.json());
          const d = parsed.success ? parsed.data.data : null;
          if (!d?.email) {
            return { provider: 'hunter', field, status: 'not_found', value: null, confidence: 0 };
          }
          const vStatus = d.verification?.status ?? 'unknown';
          const status =
            vStatus === 'valid' ? 'verified' : vStatus === 'accept_all' ? 'risky' : 'unverified';
          const confidence = Number(Math.min(1, Math.max(0, (d.score ?? 0) / 100)).toFixed(2));
          return {
            provider: 'hunter',
            field,
            status,
            value: d.email,
            confidence,
            deliverability:
              status === 'verified' ? 'deliverable' : status === 'risky' ? 'risky' : 'unknown',
          };
        }

        const qs = new URLSearchParams({ domain: input.domain, api_key: apiKey });
        const res = await fetch(`${baseUrl}/v2/domain-search?${qs.toString()}`, {
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) {
          return {
            provider: 'hunter',
            field,
            status: 'error',
            value: null,
            confidence: 0,
            errorMessage: `Hunter HTTP ${res.status}`,
          };
        }
        const parsed = HunterDomainSchema.safeParse(await res.json());
        const d = parsed.success ? parsed.data.data : null;
        const val =
          field === 'domain'
            ? d?.domain ?? null
            : [d?.city, d?.state, d?.country].filter(Boolean).join(', ') || null;
        if (!val) {
          return { provider: 'hunter', field, status: 'not_found', value: null, confidence: 0 };
        }
        return { provider: 'hunter', field, status: 'verified', value: val, confidence: 0.9 };
      } catch (error) {
        return {
          provider: 'hunter',
          field,
          status: 'error',
          value: null,
          confidence: 0,
          errorMessage: sanitizeKey(String(error), apiKey),
        };
      }
    },
  };
}
