import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface CalloutProps {
  metric: string;
  caption: string;
  onClose?: () => void;
  className?: string;
}

/** Floating glass callout displaying a light metric, caption, and optional close button. */
export function Callout({ metric, caption, onClose, className }: CalloutProps) {
  return (
    <div className={cn('glass-callout relative px-[var(--s-4)] py-[var(--s-3)]', className)}>
      <div className="flex items-start justify-between gap-[var(--s-3)]">
        <div>
          <p className="text-[24px] leading-[28px] font-light text-[var(--ink-900)] tnum">{metric}</p>
          <p className="mt-[var(--s-1)] type-sublabel">{caption}</p>
        </div>
        {onClose ? (
          <button
            type="button"
            aria-label="Close callout"
            onClick={onClose}
            className="inline-flex h-6 w-6 items-center justify-center rounded-[var(--r-chip)] text-[var(--ink-600)] hover:text-[var(--ink-900)] focus-ring cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
