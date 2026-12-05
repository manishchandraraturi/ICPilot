export const SCORING_CONFIG = {
  weights: {
    fit: 0.55,
    intent: 0.45,
  },
  fitComponents: {
    industryMatch: 30,
    sizeMatch: 25,
    geoMatch: 20,
    techMatch: 25,
  },
  tierThresholds: {
    A: 75,
    B: 50,
    C: 0,
  },
  signalHalfLifeDays: 30,
} as const;

export type LeadTier = 'A' | 'B' | 'C';

export function tierFromCompositeScore(score: number): LeadTier {
  if (score >= SCORING_CONFIG.tierThresholds.A) return 'A';
  if (score >= SCORING_CONFIG.tierThresholds.B) return 'B';
  return 'C';
}
