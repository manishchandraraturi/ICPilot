import { and, desc, eq, inArray } from 'drizzle-orm';
import { meter } from '@/lib/billing/meter';
import { getDb } from '@/lib/db/client';
import { companies, competitors, leads, signals, sources } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { ok, type Result } from '@/lib/result';

export interface JobReqEvaluationItem {
  companyId: string;
  company: string;
  relevantJobs: number;
  evidence: Array<{ title: string; url: string }>;
  corroborating: string[];
  stage: 'likely_evaluating' | 'possible';
}

export interface DisplacementOpportunityItem {
  companyId: string;
  company: string;
  competitor: string;
  usesSource: string;
  signals: Array<{ type: string; title: string; url: string; detectedAt: string }>;
}

const DEFAULT_BUYER_KEYWORDS = [
  'vp',
  'head',
  'director',
  'engineer',
  'revops',
  'finance',
  'security',
  'data',
];

const CORROBORATING_TYPES = new Set(['funding', 'exec_hire', 'tech_change']);
const DISPLACEMENT_TYPES = new Set([
  'churn_risk',
  'renewal_window',
  'competitor_negative',
  'pricing_change',
]);

/**
 * Pure evaluator for Q2 job_req_evaluations (schema.md §6.5).
 */
export function evaluateJobReqSignals(args: {
  companies: Array<{ id: string; name: string }>;
  signals: Array<{
    companyId: string;
    type: string;
    title: string;
    sourceUrl: string;
    detectedAt: Date;
  }>;
  keywords?: string[];
  now?: Date;
}): JobReqEvaluationItem[] {
  const now = args.now ?? new Date();
  const cutoff45 = now.getTime() - 45 * 24 * 60 * 60 * 1000;
  const cutoff90 = now.getTime() - 90 * 24 * 60 * 60 * 1000;
  const keywords = (args.keywords && args.keywords.length > 0 ? args.keywords : DEFAULT_BUYER_KEYWORDS).map((k) =>
    k.toLowerCase(),
  );

  const results: JobReqEvaluationItem[] = [];

  for (const company of args.companies) {
    const companySignals = args.signals.filter((s) => s.companyId === company.id);
    const matchingJobs = companySignals.filter(
      (s) =>
        s.type === 'job_posting' &&
        s.detectedAt.getTime() >= cutoff45 &&
        keywords.some((kw) => s.title.toLowerCase().includes(kw)),
    );

    if (matchingJobs.length === 0) continue;

    const corroborating = Array.from(
      new Set(
        companySignals
          .filter((s) => CORROBORATING_TYPES.has(s.type) && s.detectedAt.getTime() >= cutoff90)
          .map((s) => s.type),
      ),
    );

    const stage: 'likely_evaluating' | 'possible' =
      matchingJobs.length >= 2 || (matchingJobs.length >= 1 && corroborating.length >= 1)
        ? 'likely_evaluating'
        : 'possible';

    results.push({
      companyId: company.id,
      company: company.name,
      relevantJobs: matchingJobs.length,
      evidence: matchingJobs.map((j) => ({ title: j.title, url: j.sourceUrl })),
      corroborating,
      stage,
    });
  }

  return results.sort((a, b) => {
    if (a.stage !== b.stage) return a.stage === 'likely_evaluating' ? -1 : 1;
    return b.relevantJobs - a.relevantJobs;
  });
}

/**
 * Pure evaluator for Q3 displacement (schema.md §6.5).
 */
export function evaluateDisplacementOpportunities(args: {
  companies: Array<{ id: string; name: string }>;
  usesEdges: Array<{ companyId: string; competitorName: string; sourceUrl: string }>;
  signals: Array<{
    companyId: string;
    type: string;
    title: string;
    sourceUrl: string;
    detectedAt: Date;
  }>;
}): DisplacementOpportunityItem[] {
  const companyMap = new Map(args.companies.map((c) => [c.id, c.name]));
  const items: DisplacementOpportunityItem[] = [];

  for (const edge of args.usesEdges) {
    const companyName = companyMap.get(edge.companyId);
    if (!companyName) continue;

    const dispSignals = args.signals
      .filter((s) => s.companyId === edge.companyId && DISPLACEMENT_TYPES.has(s.type))
      .map((s) => ({
        type: s.type,
        title: s.title,
        url: s.sourceUrl,
        detectedAt: s.detectedAt.toISOString(),
      }));

    if (dispSignals.length === 0) continue;

    items.push({
      companyId: edge.companyId,
      company: companyName,
      competitor: edge.competitorName,
      usesSource: edge.sourceUrl,
      signals: dispSignals,
    });
  }

  return items.sort((a, b) => b.signals.length - a.signals.length);
}

/**
 * Updates leads.likelyEvaluating in Postgres for companies with stage === 'likely_evaluating'.
 */
export async function syncLikelyEvaluatingFlags(
  orgId: string,
  evaluations: JobReqEvaluationItem[],
): Promise<Result<{ updatedLeads: number }, AppError>> {
  const db = getDb();
  const evaluatingIds = evaluations
    .filter((e) => e.stage === 'likely_evaluating')
    .map((e) => e.companyId);

  let updatedLeads = 0;

  if (evaluatingIds.length > 0) {
    const res = await db
      .update(leads)
      .set({ likelyEvaluating: true })
      .where(
        and(
          eq(leads.orgId, orgId),
          eq(leads.isDemo, false),
          inArray(leads.companyId, evaluatingIds),
        ),
      )
      .returning({ id: leads.id });
    updatedLeads += res.length;
  }

  return ok({ updatedLeads });
}

/**
 * Runs Q2 job_req_evaluations and Q3 displacement for an org,
 * persists likely_evaluating flags on leads, and emits telemetry.
 */
export async function getGraphReasoningInsights(orgId: string): Promise<
  Result<
    {
      jobReqEvaluations: JobReqEvaluationItem[];
      displacementOpportunities: DisplacementOpportunityItem[];
    },
    AppError
  >
> {
  const db = getDb();

  const [companyRows, signalRows, competitorRows] = await Promise.all([
    db
      .select({ id: companies.id, name: companies.name })
      .from(companies)
      .where(and(eq(companies.orgId, orgId), eq(companies.isDemo, false))),
    db
      .select({
        companyId: signals.companyId,
        type: signals.type,
        title: signals.title,
        quote: signals.quote,
        detectedAt: signals.detectedAt,
        sourceUrl: sources.url,
      })
      .from(signals)
      .innerJoin(sources, eq(signals.sourceId, sources.id))
      .where(and(eq(signals.orgId, orgId), eq(signals.isDemo, false)))
      .orderBy(desc(signals.detectedAt))
      .limit(200),
    db
      .select({ id: competitors.id, name: competitors.name })
      .from(competitors)
      .where(and(eq(competitors.orgId, orgId), eq(competitors.isDemo, false))),
  ]);

  const jobReqEvaluations = evaluateJobReqSignals({
    companies: companyRows,
    signals: signalRows,
  });

  const usesEdges: Array<{ companyId: string; competitorName: string; sourceUrl: string }> = [];
  for (const sig of signalRows) {
    if (!DISPLACEMENT_TYPES.has(sig.type) && sig.type !== 'tech_change') continue;
    const hay = `${sig.title} ${sig.quote ?? ''}`.toLowerCase();
    for (const comp of competitorRows) {
      if (hay.includes(comp.name.trim().toLowerCase())) {
        usesEdges.push({
          companyId: sig.companyId,
          competitorName: comp.name,
          sourceUrl: sig.sourceUrl,
        });
      }
    }
  }

  const displacementOpportunities = evaluateDisplacementOpportunities({
    companies: companyRows,
    usesEdges,
    signals: signalRows,
  });

  await syncLikelyEvaluatingFlags(orgId, jobReqEvaluations);

  await emitAgentEvent({
    orgId,
    type: 'graph',
    message: `Evaluated Q2 (${jobReqEvaluations.length}) and Q3 (${displacementOpportunities.length}) graph reasoning queries`,
    data: {
      jobReqCount: jobReqEvaluations.length,
      displacementCount: displacementOpportunities.length,
    },
  });

  await meter(orgId, 'graph_queries_evaluated', 2);

  return ok({
    jobReqEvaluations,
    displacementOpportunities,
  });
}
