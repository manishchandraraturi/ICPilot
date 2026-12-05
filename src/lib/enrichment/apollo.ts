import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import type { EnrichmentProvider, EnrichmentRequest, EnrichmentResult } from './types';

const ApolloResponseSchema = z.object({
  person: z
    .object({
      email: z.string().email().nullable().optional(),
      email_status: z.string().nullable().optional(),
      linkedin_url: z.string().url().nullable().optional(),
      title: z.string().nullable().optional(),
      organization: z
        .object({
          primary_domain: z.string().nullable().optional(),
          city: z.string().nullable().optional(),
          country: z.string().nullable().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

export function createApolloProvider(baseUrl = 'https://api.apollo.io/v1'): EnrichmentProvider {
  return {
    name: 'apollo',
    isConfigured() {
      return Boolean(getServerEnv().APOLLO_API_KEY);
    },
    async enrich(req: EnrichmentRequest): Promise<Result<EnrichmentResult, AppError>> {
      const apiKey = getServerEnv().APOLLO_API_KEY;
      if (!apiKey) {
        return ok({ provider: 'apollo', status: 'not_configured' });
      }

      try {
        const res = await fetch(`${baseUrl}/people/match`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
          },
          body: JSON.stringify({
            first_name: req.firstName,
            last_name: req.lastName,
            name: req.fullName,
            domain: req.domain,
            organization_name: req.companyName,
            linkedin_url: req.linkedinUrl,
          }),
          signal: AbortSignal.timeout(10000),
        });

        if (!res.ok) {
          return err(new AppError('UPSTREAM', `Apollo API returned ${res.status}`));
        }
        const parsed = ApolloResponseSchema.safeParse(await res.json());
        const person = parsed.success ? parsed.data.person : null;
        if (!person) {
          return ok({ provider: 'apollo', status: 'not_found' });
        }

        const org = person.organization;
        const hqLocation =
          org?.city && org?.country
            ? `${org.city}, ${org.country}`
            : org?.country ?? org?.city ?? null;

        return ok({
          provider: 'apollo',
          status: person.email_status === 'verified' ? 'verified' : person.email ? 'unverified' : 'not_found',
          email: person.email ?? null,
          emailConfidence: person.email_status === 'verified' ? 90 : person.email ? 55 : null,
          linkedinUrl: person.linkedin_url ?? null,
          title: person.title ?? null,
          companyDomain: org?.primary_domain ?? req.domain,
          hqLocation,
        });
      } catch (error) {
        return err(new AppError('UPSTREAM', `Apollo request failed: ${String(error)}`));
      }
    },
  };
}
