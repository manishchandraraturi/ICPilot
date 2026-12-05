import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { companies, competitors, leads, signals, sources } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { ok, type Result } from '@/lib/result';

export interface JobReqEvaluationItem {
  companyId: string;
  companyName: string;
  signalId: string;
  signalTitle: string;
  quote: string | null;
  sourceUrl: string;
  reasoning: string;
  detectedAt: string;
}

export interface DisplacementOpportunityItem {
  companyId: string;
  companyName: string;
  competitorName: string;
  signalId: string;
  signalType: string;
  signalTitle: string;
  quote: string | null;
  sourceUrl: string;
  reasoning: string;
  detectedAt: string;
}

export interface GraphReasoningSummary {
  jobReqEvaluations: JobReqEvaluationItem[];
  displacementOpportunities: DisplacementOpportunityItem[];
  leadsFlaggedCount: number;
}

/**
 * Evaluates Q2 (job_req_evaluations -> likely_evaluating) and Q3 (displacement)
 * from verified Postgres signals & sources, updating leads.likelyEvaluating.
 */
export async function evaluateGraphReasoningForOrg(
  orgId: string,
  options?: { flagLeads?: boolean },
): Promise<Result<GraphReasoningSummary, AppError>> {
  const db = getDb();

  const signalRows = await db
    .select({
      signalId: signals.id,
      companyId: signals.companyId,
      companyName: companies.name,
      type: signals.type,
      title: signals.title,
      detail: signals.detail,
      quote: signals.quote,
      detectedAt: signals.detectedAt,
      sourceUrl: sources.url,
    })
    .from(signals)
    .innerJoin(companies, eq(signals.companyId, companies.id))
    .innerJoin(sources, eq(signals.sourceId, sources.id))
    .where(and(eq(signals.orgId, orgId), eq(signals.isDemo, false)))
    .orderBy(desc(signals.detectedAt))
    .limit(100);

  const orgCompetitors = await db
    .select({ name: competitors.name })
    .from(competitors)
    .where(and(eq(competitors.orgId, orgId), eq(competitors.isDemo, false)));

  const jobReqEvaluations: JobReqEvaluationItem[] = [];
  const displacementOpportunities: DisplacementOpportunityItem[] = [];
  const evaluatingCompanyIds = new Set<string>();

  for (const row of signalRows) {
    if (row.type === 'job_posting') {
      evaluatingCompanyIds.add(row.companyId);
      jobReqEvaluations.push({
        companyId: row.companyId,
        companyName: row.companyName,
        signalId: row.signalId,
        signalTitle: row.title,
        quote: row.quote,
        sourceUrl: row.sourceUrl,
        reasoning: `${row.companyName} is likely evaluating solutions based on hiring signal: "${row.title}".`,
        detectedAt: row.detectedAt.toISOString(),
      });
    }

    if (
      row.type === 'renewal_window' ||
      row.type === 'churn_risk' ||
      row.type === 'competitor_negative'
    ) {
      const hay = `${row.title} ${row.detail ?? ''} ${row.quote ?? ''}`.toLowerCase();
      const matchedComp =
        orgCompetitors.find((c) => hay.includes(c.name.trim().toLowerCase()))?.name ??
        'Incumbent Vendor';

      displacementOpportunities.push({
        companyId: row.companyId,
        companyName: row.companyName,
        competitorName: matchedComp,
        signalId: row.signalId,
        signalType: row.type,
        signalTitle: row.title,
        quote: row.quote,
        sourceUrl: row.sourceUrl,
        reasoning: `${row.companyName} shows a likely displacement opportunity away from ${matchedComp} (${row.type.replace('_', ' ')}).`,
        detectedAt: row.detectedAt.toISOString(),
      });
    }
  }

  let leadsFlaggedCount = 0;
  if (options?.flagLeads !== false && evaluatingCompanyIds.size > 0) {
    for (const companyId of evaluatingCompanyIds) {
      const updated = await db
        .update(leads)
        .set({ likelyEvaluating: true })
        .where(and(eq(leads.orgId, orgId), eq(leads.companyId, companyId), eq(leads.isDemo, false)))
        .returning({ id: leads.id });
      leadsFlaggedCount += updated.length;
    }

    if (leadsFlaggedCount > 0) {
      await emitAgentEvent({
        orgId,
        type: 'reason',
        message: `Flagged ${leadsFlaggedCount} lead(s) as likely_evaluating from job requisition signals`,
        data: { leadsFlaggedCount, companyCount: evaluatingCompanyIds.size },
      });
    }
  }

  return ok({
    jobReqEvaluations,
    displacementOpportunities,
    leadsFlaggedCount,
  });
}
