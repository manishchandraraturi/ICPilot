import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { companies, competitors, sources } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { ok, type Result } from '@/lib/result';
import { extractSignalsFromSources } from './extractor';
import { verifyAndPersistCompanySignals } from './store';

export interface RefreshSignalsSummary {
  companiesProcessed: number;
  signalsSaved: number;
  usesEdgesVerified: number;
  lastRefreshed: string;
}

/**
 * Re-fetches a watched company's domain/sources, extracts & verifies signals,
 * updates companies.updatedAt (last_refreshed), and returns summary.
 */
export async function refreshWatchedCompaniesForOrg(args: {
  orgId: string;
  companyId?: string;
  limit?: number;
  runId?: string;
}): Promise<Result<RefreshSignalsSummary, AppError>> {
  const db = getDb();
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 25);

  const watchedCompanies = await db
    .select({
      id: companies.id,
      name: companies.name,
      domain: companies.domain,
    })
    .from(companies)
    .where(
      args.companyId
        ? and(eq(companies.orgId, args.orgId), eq(companies.id, args.companyId))
        : and(eq(companies.orgId, args.orgId), isNotNull(companies.domain)),
    )
    .orderBy(desc(companies.createdAt))
    .limit(limit);

  const orgCompetitors = await db
    .select({ name: competitors.name })
    .from(competitors)
    .where(and(eq(competitors.orgId, args.orgId), eq(competitors.isDemo, false)));
  const competitorNames = orgCompetitors.map((c) => c.name);

  let signalsSaved = 0;
  let usesEdgesVerified = 0;
  const now = new Date();

  for (const company of watchedCompanies) {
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

    if (recentSources.length > 0) {
      const extractionRes = await extractSignalsFromSources({
        orgId: args.orgId,
        runId: args.runId,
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

      if (extractionRes.ok) {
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
          runId: args.runId,
          extraction: extractionRes.value,
          sourcesByUrl,
        });
        if (persistRes.ok) {
          signalsSaved += persistRes.value.savedSignals.length;
          usesEdgesVerified += persistRes.value.verifiedUsesEdges.length;
        }
      }
    }
  }

  await emitAgentEvent({
    orgId: args.orgId,
    runId: args.runId,
    type: 'graph',
    message: `Refreshed signals for ${watchedCompanies.length} watched company(ies)`,
    data: {
      companiesProcessed: watchedCompanies.length,
      signalsSaved,
      usesEdgesVerified,
      lastRefreshed: now.toISOString(),
    },
  });

  return ok({
    companiesProcessed: watchedCompanies.length,
    signalsSaved,
    usesEdgesVerified,
    lastRefreshed: now.toISOString(),
  });
}

/**
 * Cron entrypoint: refreshes watched companies across orgs.
 */
export async function refreshWatchedCompaniesAcrossOrgs(
  limitPerOrg = 5,
): Promise<Result<{ orgsProcessed: number; totalSignalsSaved: number; lastRefreshed: string }, AppError>> {
  const db = getDb();
  const orgRows = await db
    .selectDistinct({ orgId: companies.orgId })
    .from(companies)
    .where(isNotNull(companies.domain))
    .limit(20);

  let totalSignalsSaved = 0;
  for (const row of orgRows) {
    const res = await refreshWatchedCompaniesForOrg({
      orgId: row.orgId,
      limit: limitPerOrg,
    });
    if (res.ok) {
      totalSignalsSaved += res.value.signalsSaved;
    }
  }

  return ok({
    orgsProcessed: orgRows.length,
    totalSignalsSaved,
    lastRefreshed: new Date().toISOString(),
  });
}
