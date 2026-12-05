import {
  COMPOSITE_WEIGHTS,
  FIT_WEIGHTS,
  INTENT_HALF_LIFE_DAYS,
  INTENT_POINTS,
  MAX_COUNTED_JOB_POSTINGS,
  TIER_THRESHOLDS,
} from './config';

export type ScoreTier = 'A' | 'B' | 'C';

export interface FitBreakdown {
  score: number;
  components: {
    industry: number;
    size: number;
    persona: number;
    geography: number;
    techStack: number;
    referenceSimilarity: number;
  };
}

export interface IntentContribution {
  signalId?: string;
  type: string;
  title: string;
  basePoints: number;
  ageDays: number;
  recencyMultiplier: number;
  weightedPoints: number;
}

export interface IntentBreakdown {
  score: number;
  contributions: IntentContribution[];
}

export interface LeadScoreBreakdown {
  fit: FitBreakdown;
  intent: IntentBreakdown;
  compositeScore: number;
  tier: ScoreTier;
}

export type ComputedLeadScore = LeadScoreBreakdown;

export function computeTier(compositeScore: number): ScoreTier {
  if (compositeScore >= TIER_THRESHOLDS.A) return 'A';
  if (compositeScore >= TIER_THRESHOLDS.B) return 'B';
  return 'C';
}

export function computeCompositeScore(
  fitScore: number,
  intentScore: number,
): { compositeScore: number; tier: ScoreTier } {
  const fit = Math.min(100, Math.max(0, fitScore));
  const intent = Math.min(100, Math.max(0, intentScore));
  const compositeScore = Math.min(
    100,
    Math.max(0, Math.round(COMPOSITE_WEIGHTS.fit * fit + COMPOSITE_WEIGHTS.intent * intent)),
  );
  return { compositeScore, tier: computeTier(compositeScore) };
}

export function computeFitScore(args: {
  industryMatch: boolean;
  industrySectorMatch?: boolean;
  sizeMatch: boolean;
  sizeNearMatch?: boolean;
  personaScore?: number;
  geographyMatch: boolean;
  techStackMatch: boolean;
  referenceSimilarityScore?: number;
}): FitBreakdown {
  const industry = args.industryMatch
    ? FIT_WEIGHTS.industry
    : args.industrySectorMatch
      ? 15
      : 0;
  const size = args.sizeMatch ? FIT_WEIGHTS.size : args.sizeNearMatch ? 10 : 0;
  const persona = Math.min(
    FIT_WEIGHTS.persona,
    Math.max(0, Math.round((args.personaScore ?? 0) * FIT_WEIGHTS.persona)),
  );
  const geography = args.geographyMatch ? FIT_WEIGHTS.geography : 0;
  const techStack = args.techStackMatch ? FIT_WEIGHTS.techStack : 0;
  const referenceSimilarity = Math.min(
    FIT_WEIGHTS.referenceSimilarity,
    Math.max(0, Math.round((args.referenceSimilarityScore ?? 0) * FIT_WEIGHTS.referenceSimilarity)),
  );

  const score = Math.min(
    100,
    industry + size + persona + geography + techStack + referenceSimilarity,
  );

  return {
    score,
    components: {
      industry,
      size,
      persona,
      geography,
      techStack,
      referenceSimilarity,
    },
  };
}

function basePointsForSignal(type: string): number {
  switch (type) {
    case 'funding':
      return INTENT_POINTS.funding;
    case 'job_posting':
      return INTENT_POINTS.relevant_job_posting;
    case 'exec_hire':
      return INTENT_POINTS.exec_hire;
    case 'tech_change':
      return INTENT_POINTS.tech_change;
    case 'churn_risk':
    case 'renewal_window':
    case 'competitor_negative':
    case 'pricing_change':
      return INTENT_POINTS.competitor_churn_or_renewal;
    case 'press_mention':
      return INTENT_POINTS.press_mention;
    default:
      return 0;
  }
}

export function computeIntentScore(
  signals: ReadonlyArray<{ id?: string; type: string; title: string; detectedAt: Date }>,
  now = new Date(),
): IntentBreakdown {
  const nowMs = now.getTime();
  const jobSignals = signals
    .filter((s) => s.type === 'job_posting')
    .sort((a, b) => b.detectedAt.getTime() - a.detectedAt.getTime())
    .slice(0, MAX_COUNTED_JOB_POSTINGS);

  const nonJobSignals = signals.filter((s) => s.type !== 'job_posting');
  const counted = [...jobSignals, ...nonJobSignals];

  const contributions: IntentContribution[] = [];
  let rawSum = 0;

  for (const sig of counted) {
    const basePoints = basePointsForSignal(sig.type);
    const ageDays = Math.max(0, (nowMs - sig.detectedAt.getTime()) / 86_400_000);
    const recencyMultiplier = Math.pow(0.5, ageDays / INTENT_HALF_LIFE_DAYS);
    const weightedPoints = basePoints * recencyMultiplier;
    rawSum += weightedPoints;
    contributions.push({
      signalId: sig.id,
      type: sig.type,
      title: sig.title,
      basePoints,
      ageDays: Number(ageDays.toFixed(1)),
      recencyMultiplier: Number(recencyMultiplier.toFixed(3)),
      weightedPoints: Number(weightedPoints.toFixed(2)),
    });
  }

  return {
    score: Math.min(100, Math.round(rawSum)),
    contributions,
  };
}
