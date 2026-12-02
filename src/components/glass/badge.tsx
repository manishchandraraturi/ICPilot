import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'navy' | 'ok' | 'warn' | 'bad' | 'info';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  children: ReactNode;
}

const TONE_CLASS: Record<BadgeTone, string> = {
  navy: 'bg-[var(--ink-900)] text-[var(--ink-on-navy)]',
  ok: 'bg-[var(--ok)] text-[var(--ink-on-navy)]',
  warn: 'bg-[var(--warn)] text-[var(--ink-on-navy)]',
  bad: 'bg-[var(--bad)] text-[var(--ink-on-navy)]',
  info: 'bg-[var(--info)] text-[var(--ink-on-navy)]',
};

/** Compact count or status badge using tabular numerals. */
export function Badge({ tone = 'navy', className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex min-w-[20px] h-[20px] items-center justify-center px-1.5 rounded-[var(--r-chip)] type-badge tnum',
        TONE_CLASS[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
