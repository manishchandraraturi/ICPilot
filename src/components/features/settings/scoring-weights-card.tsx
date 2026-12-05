import { Badge, Surface } from '@/components/glass';
import {
  COMPOSITE_WEIGHTS,
  FIT_WEIGHTS,
  INTENT_HALF_LIFE_DAYS,
  INTENT_POINTS,
  TIER_THRESHOLDS,
} from '@/lib/scoring';

export function ScoringWeightsCard() {
  return (
    <Surface className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-[var(--text-primary)]">
          Fit &amp; Intent Scoring Weights
        </h2>
        <Badge tone="info">Read-Only</Badge>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-[var(--text-secondary)]">
        <div>
          Composite: {Math.round(COMPOSITE_WEIGHTS.fit * 100)}% Fit /{' '}
          {Math.round(COMPOSITE_WEIGHTS.intent * 100)}% Intent
        </div>
        <div>
          Tiers: A &ge; {TIER_THRESHOLDS.A}, B {TIER_THRESHOLDS.B}&ndash;74, C &lt;{' '}
          {TIER_THRESHOLDS.B}
        </div>
        <div>
          Fit: Ind {FIT_WEIGHTS.industry}, Size {FIT_WEIGHTS.size}, Persona {FIT_WEIGHTS.persona},
          Geo {FIT_WEIGHTS.geography}, Tech {FIT_WEIGHTS.techStack}, Ref{' '}
          {FIT_WEIGHTS.referenceSimilarity}
        </div>
        <div>
          Intent ({INTENT_HALF_LIFE_DAYS}d half-life): Funding {INTENT_POINTS.funding}, Jobs{' '}
          {INTENT_POINTS.relevant_job_posting}, Churn/Renewal{' '}
          {INTENT_POINTS.competitor_churn_or_renewal}
        </div>
      </div>
    </Surface>
  );
}
