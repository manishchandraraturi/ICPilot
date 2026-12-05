import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import type { EnrichmentProvider, EnrichmentRequest, EnrichmentResult } from './types';

const HunterResponseSchema = z.object({
  data: z
    .object({
      email: z.string().email().nullable().optional(),
      score: z.number().min(0).max(100).nullable().optional(),
      linkedin_url: z.string().url().nullable().optional(),
      position: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});

export function createHunterProvider(baseUrl = 'https://api.hunter.io/v2'): EnrichmentProvider {
  return {
    name: 'hunter',
    isConfigured() {
      return Boolean(getServerEnv().HUNTER_API_KEY);
    },
    async enrich(req: EnrichmentRequest): Promise<Result<EnrichmentResult, AppError>> {
      const apiKey = getServerEnv().HUNTER_API_KEY;
      if (!apiKey) {
        return ok({ provider: 'hunter', status: 'not_configured' });
      }

      const params = new URLSearchParams({
        domain: req.domain,
        api_key: apiKey,
      });
      if (req.firstName) params.set('first_name', req.firstName);
      if (req.lastName) params.set('last_name', req.lastName);
      if (req.fullName && !req.firstName) params.set('full_name', req.fullName);

      try {
        const res = await fetch(`${baseUrl}/email-finder?${params.toString()}`, {
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          return err(new AppError('UPSTREAM', `Hunter API returned ${res.status}`));
        }
        const parsed = HunterResponseSchema.safeParse(await res.json());
        if (!parsed.success || !parsed.data.data?.email) {
          return ok({ provider: 'hunter', status: 'not_found' });
        }
        const d = parsed.data.data;
        const score = d.score ?? 0;
        return ok({
          provider: 'hunter',
          status: score >= 70 ? 'verified' : 'unverified',
          email: d.email,
          emailConfidence: score,
          linkedinUrl: d.linkedin_url ?? null,
          title: d.position ?? null,
          companyDomain: req.domain,
        });
      } catch (error) {
        return err(new AppError('UPSTREAM', `Hunter request failed: ${String(error)}`));
      }
    },
  };
}
