import { and, desc, eq } from 'drizzle-orm';
import { getOrgCreditBalance } from '@/lib/billing/credits';
import { getDb } from '@/lib/db/client';
import { companies, enrichmentResults, leads, people } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import { getEnrichmentProviderStatuses } from './registry';
import { enrichLeadById } from './service';
import type { EnrichmentField, EnrichmentProviderName, EnrichmentStatus } from './types';
import type { WaterfallFieldOutcome } from './waterfall';

export interface LeadFieldEnrichmentSnapshot {
  status: EnrichmentStatus;
  confidence: number;
  provider: EnrichmentProviderName | null;
  value: string | null;
  mxValid: boolean | null;
  enrichedAt: string | null;
}

export interface LeadEnrichmentRow {
  leadId: string;
  companyId: string;
  companyName: string;
  domain: string | null;
  hqLocation: string | null;
  personId: string | null;
  personName: string | null;
  personTitle: string | null;
  email: string | null;
  linkedinUrl: string | null;
  isDemo: boolean;
  fields: Record<EnrichmentField, LeadFieldEnrichmentSnapshot>;
}

const FIELDS: readonly EnrichmentField[] = ['email', 'linkedin', 'domain', 'hq'];

export async function listEnrichmentOverviewForOrg(
  orgId: string,
  includeDemo = false,
): Promise<
  Result<
    {
      providerStatuses: Record<EnrichmentProviderName, 'configured' | 'not_configured'>;
      creditBalance: number;
      leads: LeadEnrichmentRow[];
    },
    AppError
  >
> {
  const db = getDb();
  const providerStatuses = getEnrichmentProviderStatuses();
  const anyConfigured = Object.values(providerStatuses).some((s) => s === 'configured');
  const defaultStatus: EnrichmentStatus = anyConfigured ? 'not_found' : 'not_configured';

  const balRes = await getOrgCreditBalance(orgId);
  const creditBalance = balRes.ok ? balRes.value : 0;

  const leadRows = await db
    .select({
      leadId: leads.id,
      companyId: companies.id,
      companyName: companies.name,
      domain: companies.domain,
      personId: people.id,
      personName: people.fullName,
      personTitle: people.title,
      linkedinUrl: people.linkedinUrl,
      isDemo: leads.isDemo,
    })
    .from(leads)
    .innerJoin(companies, eq(leads.companyId, companies.id))
    .leftJoin(people, eq(people.companyId, companies.id))
    .where(
      includeDemo
        ? and(eq(leads.orgId, orgId), eq(leads.excluded, false))
        : and(eq(leads.orgId, orgId), eq(leads.isDemo, false), eq(leads.excluded, false)),
    )
    .orderBy(desc(leads.createdAt))
    .limit(50);

  const erRows = await db
    .select()
    .from(enrichmentResults)
    .where(eq(enrichmentResults.orgId, orgId))
    .orderBy(desc(enrichmentResults.createdAt))
    .limit(200);

  const mapped: LeadEnrichmentRow[] = leadRows.map((row) => {
    const fields = {} as Record<EnrichmentField, LeadFieldEnrichmentSnapshot>;
    for (const f of FIELDS) {
      const match = erRows.find((e) => e.leadId === row.leadId && e.field === f);
      fields[f] = match
        ? {
            status: match.status as EnrichmentStatus,
            confidence: Number(match.confidence ?? 0),
            provider: match.provider as EnrichmentProviderName,
            value: match.value,
            mxValid: match.mxValid,
            enrichedAt: match.createdAt ? match.createdAt.toISOString() : null,
          }
        : {
            status: defaultStatus,
            confidence: 0,
            provider: null,
            value: null,
            mxValid: null,
            enrichedAt: null,
          };
    }

    return {
      ...row,
      hqLocation: fields.hq.value,
      email: fields.email.value,
      fields,
    };
  });

  return ok({ providerStatuses, creditBalance, leads: mapped });
}

export async function enrichLeadsBatch(args: {
  orgId: string;
  leadIds: string[];
  fields?: ReadonlyArray<EnrichmentField>;
  providerOrder?: ReadonlyArray<EnrichmentProviderName>;
}): Promise<
  Result<
    {
      results: Array<{ leadId: string; results: WaterfallFieldOutcome[]; creditsCharged: number }>;
      enrichedCount: number;
      failedCount: number;
    },
    AppError
  >
> {
  const uniqueIds = Array.from(new Set(args.leadIds)).slice(0, 25);
  const results: Array<{
    leadId: string;
    results: WaterfallFieldOutcome[];
    creditsCharged: number;
  }> = [];
  let failedCount = 0;

  for (const leadId of uniqueIds) {
    const res = await enrichLeadById({
      orgId: args.orgId,
      leadId,
      fields: args.fields,
      providerOrder: args.providerOrder,
    });
    if (!res.ok) {
      if (res.error.code === 'CREDITS_EXHAUSTED' && results.length === 0) {
        return err(res.error);
      }
      failedCount += 1;
      continue;
    }
    results.push(res.value);
  }

  return ok({
    results,
    enrichedCount: results.length,
    failedCount,
  });
}
