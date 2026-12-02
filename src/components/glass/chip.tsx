import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  active?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  asButton?: boolean;
  children: ReactNode;
}

/** Pill-shaped glass chip for filters and compact actions. */
export function Chip({
  active = false,
  leading,
  trailing,
  asButton = true,
  disabled = false,
  className,
  children,
  ...rest
}: ChipProps) {
  const sharedClass = cn(
    'inline-flex h-[40px] items-center gap-[var(--s-2)] px-[var(--s-4)] type-nav text-[var(--ink-900)]',
    active ? 'glass-solid rounded-[var(--r-chip)] font-medium' : 'glass-chip',
    asButton && 'glass-interactive focus-ring cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
    className,
  );

  if (!asButton) {
    return (
      <span className={sharedClass}>
        {leading}
        <span>{children}</span>
        {trailing}
      </span>
    );
  }

  return (
    <button type="button" disabled={disabled} className={sharedClass} {...rest}>
      {leading}
      <span>{children}</span>
      {trailing}
    </button>
  );
}
