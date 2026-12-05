'use client';

import { useState } from 'react';
import { Badge, Surface } from '@/components/glass';
import type { LeadScoreBreakdown, ScoreTier } from '@/lib/scoring';

export interface ScoreBreakdownPopoverProps {
  compositeScore: number;
  tier: ScoreTier;
  breakdown?: LeadScoreBreakdown | null;
}

export function ScoreBreakdownPopover({
  compositeScore,
  tier,
  breakdown,
}: ScoreBreakdownPopoverProps) {
  const [open, setOpen] = useState(false);
  const tone = tier === 'A' ? 'ok' : tier === 'B' ? 'info' : 'warn';

  return (
    <div
      className="relative inline-flex items-center gap-2"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      tabIndex={0}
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
        <Surface className="absolute left-0 top-7 z-30 w-64 p-3 text-xs space-y-1.5">
          <div className="font-medium text-[var(--text-primary)]">
            Composite {compositeScore} (Tier {tier})
          </div>
          {breakdown ? (
            <>
              <div className="text-[var(--text-secondary)]">
                Fit ({breakdown.fit.score}/100): Ind {breakdown.fit.components.industry}, Size{' '}
                {breakdown.fit.components.size}, Persona {breakdown.fit.components.persona}, Geo{' '}
                {breakdown.fit.components.geography}, Tech {breakdown.fit.components.techStack}, Ref{' '}
                {breakdown.fit.components.referenceSimilarity}
              </div>
              <div className="text-[var(--text-secondary)]">
                Intent ({breakdown.intent.score}/100): {breakdown.intent.contributions.length}{' '}
                signal(s)
              </div>
            </>
          ) : (
            <div className="text-[var(--text-secondary)]">Breakdown unavailable</div>
          )}
        </Surface>
      ) : null}
    </div>
  );
}
