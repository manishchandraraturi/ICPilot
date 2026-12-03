import { cn } from '@/lib/cn';

export interface ScoreBarProps {
  score: number | null | undefined;
  className?: string;
}

/** Clamps a numeric score safely to [0, 100] with zero NaN output. */
export function clampScore(score: number | null | undefined): number | null {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** Compact horizontal Fit & Intent score bar with right-aligned tabular numeral. */
export function ScoreBar({ score, className }: ScoreBarProps) {
  const safe = clampScore(score);
  if (safe === null) {
    return <span className="type-table text-[var(--ink-400)]">—</span>;
  }

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className="h-1.5 w-16 overflow-hidden rounded-[var(--r-chip)] bg-[var(--ink-200)]">
        <div
          style={{ width: `${safe}%` }}
          className="h-full rounded-[var(--r-chip)] bg-[var(--ink-900)]"
        />
      </div>
      <span className="w-7 text-right type-table tnum">{safe}</span>
    </div>
  );
}
