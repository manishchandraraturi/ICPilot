'use client';

import { Badge } from '@/components/glass';
import { cn } from '@/lib/cn';

export interface SampleDataToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  demoCount?: number;
  className?: string;
}

/** Accessible glass-chip switch controlling whether is_demo=true rows appear in views/analytics. */
export function SampleDataToggle({
  checked,
  onChange,
  demoCount,
  className,
}: SampleDataToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'glass-interactive focus-ring inline-flex h-[40px] cursor-pointer items-center gap-[var(--s-3)] rounded-[var(--r-chip)] px-[var(--s-4)] text-[14px] text-[var(--ink-900)]',
        checked ? 'glass-solid font-medium' : 'glass-chip',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-[var(--r-chip)] transition-colors',
          checked ? 'bg-[var(--ink-900)]' : 'bg-[var(--ink-200)]',
        )}
      >
        <span
          className={cn(
            'inline-block h-3.5 w-3.5 rounded-full bg-[var(--ink-on-navy)] transition-transform',
            checked ? 'translate-x-4' : 'translate-x-1',
          )}
        />
      </span>
      <span>Include sample data</span>
      {typeof demoCount === 'number' && demoCount > 0 ? <Badge tone="warn">{demoCount}</Badge> : null}
    </button>
  );
}
