import { cn } from '@/lib/cn';

export type TierValue = 'A' | 'B' | 'C';

export interface TierPillProps {
  tier: TierValue | null | undefined;
  className?: string;
}

const TIER_CLASS: Record<TierValue, string> = {
  A: 'bg-[var(--ink-900)] text-[var(--ink-on-navy)]',
  B: 'glass-solid text-[var(--ink-900)]',
  C: 'glass-chip text-[var(--ink-600)]',
};

/** Compact Fit & Intent tier pill (A / B / C). */
export function TierPill({ tier, className }: TierPillProps) {
  if (!tier) {
    return <span className="type-table text-[var(--ink-400)]">—</span>;
  }

  return (
    <span
      className={cn(
        'inline-flex h-6 min-w-[24px] items-center justify-center rounded-[var(--r-chip)] px-2 type-badge',
        TIER_CLASS[tier],
        className,
      )}
    >
      {tier}
    </span>
  );
}
