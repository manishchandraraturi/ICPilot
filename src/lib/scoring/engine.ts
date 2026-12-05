import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { companies, leads, signals } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { ok, type Result } from '@/lib/result';
import { SCORING_CONFIG, tierFromCompositeScore, type LeadTier } from './config';

export interface FitInput {
  industryMatch: boolean;
  sizeMatch: boolean;
  geoMatch: boolean;
  techMatch: boolean;
}

export interface IntentSignalInput {
  type: string;
  strength: number;
  detectedAt: Date;
}

export interface ScoreBreakdown {
  fit: {
    industry: number;
    size: number;
    geo: number;
    tech: number;
    total: number;
  };
  intent: {
    signalCount: number;
    weightedSum: number;
    total: number;
  };
  composite: number;
  tier: LeadTier;
}

export function computeLeadScore(args: {
  fit: FitInput;
  signals: IntentSignalInput[];
  now?: Date;
}): {
  fitScore: number;
  intentScore: number;
  compositeScore: number;
  tier: LeadTier;
  breakdown: ScoreBreakdown;
} {
  const now = args.now ?? new Date();
  const fc = SCORING_CONFIG.fitComponents;

  const industry = args.fit.industryMatch ? fc.industryMatch : 0;
  const size = args.fit.sizeMatch ? fc.sizeMatch : 0;
  const geo = args.fit.geoMatch ? fc.geoMatch : 0;
  const tech = args.fit.techMatch ? fc.techMatch : 0;
  const fitScore = Math.min(100, industry + size + geo + tech);

  let weightedSum = 0;
  for (const sig of args.signals) {
    const ageDays = Math.max(0, (now.getTime() - sig.detectedAt.getTime()) / (1000 * 60 * 60 * 24));
    const decay = Math.pow(0.5, ageDays / SCORING_CONFIG.signalHalfLifeDays);
    weightedSum += Math.max(0, Math.min(1, sig.strength)) * decay * 35;
  }
  const intentScore = Math.min(100, Math.round(weightedSum));

  const compositeScore = Math.min(
    100,
    Math.round(
      fitScore * SCORING_CONFIG.weights.fit + intentScore * SCORING_CONFIG.weights.intent,
    ),
  );
  const tier = tierFromCompositeScore(compositeScore);

  return {
    fitScore,
    intentScore,
    compositeScore,
    tier,
    breakdown: {
      fit: { industry, size, geo, tech, total: fitScore },
      intent: { signalCount: args.signals.length, weightedSum: Number(weightedSum.toFixed(2)), total: intentScore },
      composite: compositeScore,
      tier,
    },
  };
}

/**
 * Re-scores all non-demo, non-excluded leads for an org from current signals.
 */
export async function rescoreLeadsForOrg(
  orgId: string,
): Promise<Result<{ rescoredCount: number }, AppError>> {
  const db = getDb();
  const orgLeads = await db
    .select({
      id: leads.id,
      companyId: leads.companyId,
      industry: companies.industry,
      employeeCount: companies.employeeCount,
      hqCountry: companies.hqCountry,
    })
    .from(leads)
    .innerJoin(companies, eq(leads.companyId, companies.id))
    .where(and(eq(leads.orgId, orgId), eq(leads.isDemo, false), eq(leads.excluded, false)));

  const orgSignals = await db
    .select({
      companyId: signals.companyId,
      type: signals.type,
      strength: signals.strength,
      detectedAt: signals.detectedAt,
    })
    .from(signals)
    .where(and(eq(signals.orgId, orgId), eq(signals.isDemo, false)));

  let rescoredCount = 0;
  for (const lead of orgLeads) {
    const compSignals = orgSignals
      .filter((s) => s.companyId === lead.companyId)
      .map((s) => ({
        type: s.type,
        strength: Number(s.strength ?? 0.5),
        detectedAt: s.detectedAt,
      }));

    const scored = computeLeadScore({
      fit: {
        industryMatch: Boolean(lead.industry),
        sizeMatch: lead.employeeCount !== null,
        geoMatch: Boolean(lead.hqCountry),
        techMatch: compSignals.some((s) => s.type === 'tech_change'),
      },
      signals: compSignals,
    });

    await db
      .update(leads)
      .set({
        fitScore: scored.fitScore,
        intentScore: scored.intentScore,
        compositeScore: scored.compositeScore,
        tier: scored.tier,
        scoreBreakdown: scored.breakdown,
      })
      .where(eq(leads.id, lead.id));

    rescoredCount += 1;
  }

  return ok({ rescoredCount });
}
