import { and, eq } from 'drizzle-orm';
import { CREDIT_COSTS, assertCredits, debitCreditsForLead } from '@/lib/billing/credits';
import { meter } from '@/lib/billing/meter';
import { getDb } from '@/lib/db/client';
import { companies, enrichmentResults, leads, people } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { err, ok, type Result } from '@/lib/result';
import type { MxResolverFn } from './mx';
import type { EnrichmentField, EnrichmentInput, EnrichmentProvider, EnrichmentProviderName } from './types';
import { runEnrichmentWaterfallForField, type WaterfallFieldOutcome } from './waterfall';

export async function enrichLeadById(args: {
  orgId: string;
  leadId: string;
  fields?: ReadonlyArray<EnrichmentField>;
  providerOrder?: ReadonlyArray<EnrichmentProviderName>;
  providers?: ReadonlyArray<EnrichmentProvider>;
  resolveMxFn?: MxResolverFn;
}): Promise<
  Result<{ leadId: string; results: WaterfallFieldOutcome[]; creditsCharged: number }, AppError>
> {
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

  const creditCheck = await assertCredits(args.orgId, 'enrich');
  if (!creditCheck.ok) {
    return err(creditCheck.error);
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

  const fields = args.fields ?? (['email', 'linkedin', 'domain', 'hq'] as const);
  const outcomes: WaterfallFieldOutcome[] = [];

  for (const field of fields) {
    const outcome = await runEnrichmentWaterfallForField({
      orgId: args.orgId,
      input,
      field,
      providers: args.providers,
      providerOrder: args.providerOrder,
      resolveMxFn: args.resolveMxFn,
    });
    outcomes.push(outcome);

    await db.insert(enrichmentResults).values({
      orgId: args.orgId,
      leadId: lead.id,
      personId: person?.id ?? null,
      companyId: company.id,
      field,
      value: outcome.finalResult.value,
      provider: outcome.finalResult.provider,
      status: outcome.finalResult.status,
      confidence: outcome.finalResult.confidence.toFixed(2),
      mxValid: outcome.mxValid,
      deliverability: outcome.finalResult.deliverability ?? null,
    });
  }

  const emailOut = outcomes.find((o) => o.field === 'email');
  const liOut = outcomes.find((o) => o.field === 'linkedin');
  if (person && (emailOut?.finalResult.value || liOut?.finalResult.value)) {
    await db
      .update(people)
      .set({
        ...(emailOut?.finalResult.value ? { email: emailOut.finalResult.value } : {}),
        ...(liOut?.finalResult.value ? { linkedinUrl: liOut.finalResult.value } : {}),
      })
      .where(eq(people.id, person.id));
  }

  const domOut = outcomes.find((o) => o.field === 'domain');
  if (domOut?.finalResult.value) {
    await db
      .update(companies)
      .set({ domain: domOut.finalResult.value })
      .where(eq(companies.id, company.id));
  }

  await emitAgentEvent({
    orgId: args.orgId,
    type: 'enrich',
    message: `Enriched ${company.name} (${outcomes.length} fields)`,
    data: { leadId: lead.id, companyId: company.id },
  });

  await meter(args.orgId, 'leads_enriched', 1, { leadId: args.leadId });
  await debitCreditsForLead({
    orgId: args.orgId,
    leadId: args.leadId,
    kind: 'enrich',
    credits: CREDIT_COSTS.enrich,
  });

  return ok({
    leadId: lead.id,
    results: outcomes,
    creditsCharged: CREDIT_COSTS.enrich,
  });
}
