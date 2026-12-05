import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { companies, enrichmentResults, leads, people } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { err, ok, type Result } from '@/lib/result';
import { verifyDomainMx, type MxResolver } from './mx';
import { getEnrichmentProviders } from './registry';
import type {
  EnrichmentField,
  EnrichmentInput,
  EnrichmentProvider,
  EnrichmentProviderResult,
} from './types';

export interface WaterfallEnrichmentSummary {
  leadId: string;
  results: Record<EnrichmentField, EnrichmentProviderResult>;
  mxValid: boolean;
  providersAttempted: number;
}

const FIELDS: readonly EnrichmentField[] = ['email', 'linkedin', 'domain', 'hq'];

async function enrichFieldWithWaterfall(
  providers: EnrichmentProvider[],
  input: EnrichmentInput,
  field: EnrichmentField,
): Promise<{ best: EnrichmentProviderResult; attempted: number }> {
  let attempted = 0;
  let fallback: EnrichmentProviderResult = {
    provider: providers[0]?.name ?? 'hunter',
    field,
    status: 'not_found',
    value: null,
    confidence: 0,
  };

  for (const provider of providers) {
    if (!provider.isConfigured()) {
      continue;
    }
    attempted += 1;
    const res = await provider.enrich(input, field);
    if (res.status === 'verified' && res.value) {
      return { best: res, attempted };
    }
    if ((res.status === 'risky' || res.status === 'unverified') && res.value && !fallback.value) {
      fallback = res;
    }
  }

  return { best: fallback, attempted };
}

/**
 * Runs the 4-provider enrichment waterfall for a lead, validates MX via node:dns,
 * persists enrichment_results in Postgres, and emits telemetry.
 */
export async function runEnrichmentWaterfall(args: {
  orgId: string;
  leadId: string;
  providers?: EnrichmentProvider[];
  mxResolver?: MxResolver;
}): Promise<Result<WaterfallEnrichmentSummary, AppError>> {
  const db = getDb();
  const [lead] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, args.leadId), eq(leads.orgId, args.orgId)))
    .limit(1);

  if (!lead) {
    return err(new AppError('NOT_FOUND', 'Lead not found'));
  }

  const [company] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.id, lead.companyId), eq(companies.orgId, args.orgId)))
    .limit(1);

  if (!company) {
    return err(new AppError('NOT_FOUND', 'Company not found'));
  }

  const [person] = await db
    .select()
    .from(people)
    .where(and(eq(people.companyId, company.id), eq(people.orgId, args.orgId)))
    .limit(1);

  const input: EnrichmentInput = {
    leadId: lead.id,
    personId: person?.id,
    companyId: company.id,
    fullName: person?.fullName ?? null,
    companyName: company.name,
    domain: company.domain,
    linkedinUrl: person?.linkedinUrl ?? null,
  };

  const providers = args.providers ?? getEnrichmentProviders();
  const results = {} as Record<EnrichmentField, EnrichmentProviderResult>;
  let providersAttempted = 0;

  for (const field of FIELDS) {
    const { best, attempted } = await enrichFieldWithWaterfall(providers, input, field);
    results[field] = best;
    providersAttempted += attempted;
  }

  const emailDomain = results.email.value?.split('@')[1] ?? company.domain ?? '';
  const mx = emailDomain ? await verifyDomainMx(emailDomain, args.mxResolver) : { mxValid: false };

  for (const field of FIELDS) {
    const r = results[field];
    await db.insert(enrichmentResults).values({
      orgId: args.orgId,
      leadId: lead.id,
      personId: person?.id ?? null,
      companyId: company.id,
      provider: r.provider,
      field,
      value: r.value,
      status: r.status,
      confidence: r.confidence.toFixed(2),
      mxValid: field === 'email' ? mx.mxValid : null,
      deliverability: r.deliverability ?? null,
    });
  }

  if (person && (results.email.status === 'verified' || results.linkedin.status === 'verified')) {
    await db
      .update(people)
      .set({
        ...(results.email.status === 'verified' && results.email.value
          ? { email: results.email.value }
          : {}),
        ...(results.linkedin.status === 'verified' && results.linkedin.value
          ? { linkedinUrl: results.linkedin.value }
          : {}),
      })
      .where(eq(people.id, person.id));
  }

  await emitAgentEvent({
    orgId: args.orgId,
    type: 'enrich',
    message: `Enriched ${company.name} (email: ${results.email.status}, mxValid: ${mx.mxValid})`,
    data: {
      leadId: lead.id,
      companyId: company.id,
      emailStatus: results.email.status,
      mxValid: mx.mxValid,
      providersAttempted,
    },
  });

  return ok({
    leadId: lead.id,
    results,
    mxValid: mx.mxValid,
    providersAttempted,
  });
}
