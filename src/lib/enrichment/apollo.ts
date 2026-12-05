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

const ApolloPersonSchema = z
  .object({
    person: z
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

const ApolloOrgSchema = z
  .object({
    organization: z
      .object({
        primary_domain: z.string().nullable().optional(),
        city: z.string().nullable().optional(),
        state: z.string().nullable().optional(),
        country: z.string().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

export function createApolloProvider(opts?: {
  apiKey?: string;
  baseUrl?: string;
}): EnrichmentProvider {
  const baseUrl = opts?.baseUrl ?? 'https://api.apollo.io';
  const resolveKey = () => opts?.apiKey ?? getServerEnv().APOLLO_API_KEY ?? '';

  return {
    name: 'apollo',
    isConfigured() {
      return Boolean(resolveKey());
    },
    async enrich(input: EnrichmentInput, field: EnrichmentField): Promise<EnrichmentProviderResult> {
      const apiKey = resolveKey();
      if (!apiKey) {
        return { provider: 'apollo', field, status: 'not_configured', value: null, confidence: 0 };
      }

      try {
        if (field === 'email' || field === 'linkedin') {
          const { firstName, lastName } = splitPersonName(
            input.fullName,
            input.firstName,
            input.lastName,
          );
          const res = await fetch(`${baseUrl}/api/v1/people/match`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
            body: JSON.stringify({
              first_name: firstName,
              last_name: lastName,
              domain: input.domain,
              organization_name: input.companyName,
              linkedin_url: input.linkedinUrl,
            }),
            signal: AbortSignal.timeout(15000),
          });
          if (!res.ok) {
            return {
              provider: 'apollo',
              field,
              status: 'error',
              value: null,
              confidence: 0,
              errorMessage: `Apollo HTTP ${res.status}`,
            };
          }
          const parsed = ApolloPersonSchema.safeParse(await res.json());
          const person = parsed.success ? parsed.data.person : null;
          if (!person) {
            return { provider: 'apollo', field, status: 'not_found', value: null, confidence: 0 };
          }
          if (field === 'linkedin') {
            const url = normalizeLinkedinProfileUrl(person.linkedin_url);
            return url
              ? { provider: 'apollo', field, status: 'verified', value: url, confidence: 0.9 }
              : { provider: 'apollo', field, status: 'not_found', value: null, confidence: 0 };
          }
          if (!person.email) {
            return { provider: 'apollo', field, status: 'not_found', value: null, confidence: 0 };
          }
          if (person.email_status === 'verified') {
            return {
              provider: 'apollo',
              field,
              status: 'verified',
              value: person.email,
              confidence: 0.92,
              deliverability: 'deliverable',
            };
          }
          return {
            provider: 'apollo',
            field,
            status: 'unverified',
            value: person.email,
            confidence: 0.45,
            deliverability: 'unknown',
          };
        }

        if (!input.domain) {
          return { provider: 'apollo', field, status: 'not_found', value: null, confidence: 0 };
        }
        const qs = new URLSearchParams({ domain: input.domain });
        const res = await fetch(`${baseUrl}/api/v1/organizations/enrich?${qs.toString()}`, {
          headers: { 'X-Api-Key': apiKey },
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) {
          return {
            provider: 'apollo',
            field,
            status: 'error',
            value: null,
            confidence: 0,
            errorMessage: `Apollo HTTP ${res.status}`,
          };
        }
        const parsed = ApolloOrgSchema.safeParse(await res.json());
        const org = parsed.success ? parsed.data.organization : null;
        const val =
          field === 'domain'
            ? org?.primary_domain ?? null
            : [org?.city, org?.state, org?.country].filter(Boolean).join(', ') || null;
        return val
          ? { provider: 'apollo', field, status: 'verified', value: val, confidence: 0.9 }
          : { provider: 'apollo', field, status: 'not_found', value: null, confidence: 0 };
      } catch (error) {
        return {
          provider: 'apollo',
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
