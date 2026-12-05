import { and, count, desc, eq, isNotNull, max, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { agentEvents, companies, competitors, leads, signals, sources } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { err, ok, type Result } from '@/lib/result';
import { extractSignalsFromSources } from './extractor';
import { verifyAndPersistCompanySignals } from './store';

export interface SignalRefreshResult {
  orgId: string;
  lastRefreshedAt: string;
  companiesChecked: number;
  newSignals: number;
  rejectedSignals: number;
  verifiedUsesEdges: number;
}

export interface SignalRefreshStatus {
  lastRefreshedAt: string | null;
  signalCount: number;
}

/**
 * Returns the latest signal refresh timestamp and active signal count for an org/company.
 */
export async function getSignalRefreshStatus(
  orgId: string,
  companyId?: string,
): Promise<Result<SignalRefreshStatus, AppError>> {
  const db = getDb();

  const [sigAgg] = await db
    .select({
      total: count(signals.id),
      latestDetected: max(signals.detectedAt),
    })
    .from(signals)
    .where(
      companyId
        ? and(eq(signals.orgId, orgId), eq(signals.companyId, companyId), eq(signals.isDemo, false))
        : and(eq(signals.orgId, orgId), eq(signals.isDemo, false)),
    );

  const [eventRow] = await db
    .select({ ts: agentEvents.ts })
    .from(agentEvents)
    .where(
      and(
        eq(agentEvents.orgId, orgId),
        eq(agentEvents.type, 'reason'),
        sql`${agentEvents.data}->>'kind' = 'signal_refresh'`,
      ),
    )
    .orderBy(desc(agentEvents.ts))
    .limit(1);

  const latestSig = sigAgg?.latestDetected ? new Date(sigAgg.latestDetected).getTime() : 0;
  const latestEvt = eventRow?.ts ? new Date(eventRow.ts).getTime() : 0;
  const maxMs = Math.max(latestSig, latestEvt);

  return ok({
    lastRefreshedAt: maxMs > 0 ? new Date(maxMs).toISOString() : null,
    signalCount: Number(sigAgg?.total ?? 0),
  });
}

/**
 * Refreshes signals for watched/active companies in an org (or a single companyId).
 */
export async function refreshSignalsForOrg(args: {
  orgId: string;
  companyId?: string;
  maxCompanies?: number;
}): Promise<Result<SignalRefreshResult, AppError>> {
  const db = getDb();
  const cap = Math.min(20, Math.max(1, args.maxCompanies ?? 5));

  let targetCompanies: Array<{ id: string; name: string; domain: string | null }> = [];

  if (args.companyId) {
    const [row] = await db
      .select({ id: companies.id, name: companies.name, domain: companies.domain })
      .from(companies)
      .where(
        and(
          eq(companies.id, args.companyId),
          eq(companies.orgId, args.orgId),
          eq(companies.isDemo, false),
        ),
      )
      .limit(1);

    if (!row) {
      return err(new AppError('NOT_FOUND', 'Company not found'));
    }
    targetCompanies = [row];
  } else {
    targetCompanies = await db
      .selectDistinct({ id: companies.id, name: companies.name, domain: companies.domain })
      .from(companies)
      .innerJoin(leads, eq(leads.companyId, companies.id))
      .where(
        and(
          eq(companies.orgId, args.orgId),
          eq(companies.isDemo, false),
          eq(leads.isDemo, false),
          eq(leads.excluded, false),
        ),
      )
      .limit(cap);
  }

  const orgCompetitors = await db
    .select({ name: competitors.name })
    .from(competitors)
    .where(and(eq(competitors.orgId, args.orgId), eq(competitors.isDemo, false)));
  const competitorNames = orgCompetitors.map((c) => c.name);

  let newSignals = 0;
  let rejectedSignals = 0;
  let verifiedUsesEdges = 0;

  for (const company of targetCompanies) {
    const recentSources = await db
      .select({
        id: sources.id,
        url: sources.url,
        title: sources.title,
        sourceType: sources.sourceType,
        text: sources.text,
        fetchedAt: sources.fetchedAt,
      })
      .from(sources)
      .where(eq(sources.orgId, args.orgId))
      .orderBy(desc(sources.fetchedAt))
      .limit(5);

    if (recentSources.length === 0) continue;

    const extractionRes = await extractSignalsFromSources({
      orgId: args.orgId,
      companyName: company.name,
      companyDomain: company.domain,
      competitorNames,
      sources: recentSources.map((s) => ({
        id: s.id,
        url: s.url,
        title: s.title,
        sourceType: s.sourceType,
        text: s.text,
        fetchedAt: s.fetchedAt.toISOString(),
      })),
    });

    if (!extractionRes.ok) continue;

    const sourcesByUrl = new Map(
      recentSources.map((s) => [
        s.url,
        { id: s.id, url: s.url, text: s.text, fetchedAt: s.fetchedAt.toISOString() },
      ]),
    );

    const persistRes = await verifyAndPersistCompanySignals({
      orgId: args.orgId,
      companyId: company.id,
      companyName: company.name,
      extraction: extractionRes.value,
      sourcesByUrl,
    });

    if (persistRes.ok) {
      newSignals += persistRes.value.savedSignals.length;
      rejectedSignals += persistRes.value.rejectedSignalsCount;
      verifiedUsesEdges += persistRes.value.verifiedUsesEdges.length;
    }
  }

  const lastRefreshedAt = new Date().toISOString();
  await emitAgentEvent({
    orgId: args.orgId,
    type: 'reason',
    message: `Refreshed signals for ${targetCompanies.length} company(ies): ${newSignals} new signal(s)`,
    data: {
      kind: 'signal_refresh',
      lastRefreshedAt,
      companiesChecked: targetCompanies.length,
      newSignals,
      companyId: args.companyId ?? null,
    },
  });

  return ok({
    orgId: args.orgId,
    lastRefreshedAt,
    companiesChecked: targetCompanies.length,
    newSignals,
    rejectedSignals,
    verifiedUsesEdges,
  });
}

/**
 * Cron entrypoint: refreshes watched companies across active orgs.
 */
export async function refreshSignalsAcrossOrgs(args?: {
  maxOrgs?: number;
  maxCompaniesPerOrg?: number;
}): Promise<Result<{ orgsProcessed: number; totalNewSignals: number; ranAt: string }, AppError>> {
  const db = getDb();
  const orgRows = await db
    .selectDistinct({ orgId: companies.orgId })
    .from(companies)
    .where(isNotNull(companies.domain))
    .limit(args?.maxOrgs ?? 10);

  let totalNewSignals = 0;
  for (const row of orgRows) {
    const res = await refreshSignalsForOrg({
      orgId: row.orgId,
      maxCompanies: args?.maxCompaniesPerOrg ?? 5,
    });
    if (res.ok) {
      totalNewSignals += res.value.newSignals;
    }
  }

  return ok({
    orgsProcessed: orgRows.length,
    totalNewSignals,
    ranAt: new Date().toISOString(),
  });
}
