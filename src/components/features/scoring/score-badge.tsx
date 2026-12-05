'use client';

import { useState } from 'react';
import { Badge, Surface } from '@/components/glass';
import { SCORING_CONFIG, type LeadTier, type ScoreBreakdown } from '@/lib/scoring';

export interface ScoreBadgeProps {
  compositeScore: number;
  tier: LeadTier;
  fitScore?: number;
  intentScore?: number;
  breakdown?: ScoreBreakdown | null;
}

export function ScoreBadge({
  compositeScore,
  tier,
  fitScore,
  intentScore,
  breakdown,
}: ScoreBadgeProps) {
  const [open, setOpen] = useState(false);
  const tone = tier === 'A' ? 'ok' : tier === 'B' ? 'info' : 'warn';

  return (
    <div
      className="relative inline-flex items-center gap-2"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--surface-2)]">
        <div
          className="h-full rounded-full bg-[var(--ink-900)]"
          style={{ width: `${Math.max(0, Math.min(100, compositeScore))}%` }}
        />
      </div>
      <span className="text-xs font-medium text-[var(--text-primary)]">{compositeScore}</span>
      <Badge tone={tone}>Tier {tier}</Badge>

      {open ? (
        <Surface className="absolute left-0 top-7 z-30 w-56 p-3 text-xs space-y-1">
          <div className="font-medium text-[var(--text-primary)]">Score Breakdown</div>
          <div className="text-[var(--text-secondary)]">
            Fit: {breakdown?.fit.total ?? fitScore ?? 0} / 100 (55%)
          </div>
          <div className="text-[var(--text-secondary)]">
            Intent: {breakdown?.intent.total ?? intentScore ?? 0} / 100 (45%)
          </div>
          <div className="text-[var(--text-secondary)]">
            Composite: {compositeScore} (Tier {tier})
          </div>
        </Surface>
      ) : null}
    </div>
  );
}

export function ScoringWeightsCard() {
  return (
    <Surface className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-[var(--text-primary)]">
          Fit &amp; Intent Scoring Weights
        </h2>
        <Badge tone="info">Read-Only</Badge>
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs text-[var(--text-secondary)]">
        <div>Fit Weight: {Math.round(SCORING_CONFIG.weights.fit * 100)}%</div>
        <div>Intent Weight: {Math.round(SCORING_CONFIG.weights.intent * 100)}%</div>
        <div>Tier A: &ge; {SCORING_CONFIG.tierThresholds.A}</div>
        <div>Tier B: &ge; {SCORING_CONFIG.tierThresholds.B}</div>
      </div>
    </Surface>
  );
}
