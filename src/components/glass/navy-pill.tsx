import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type NavyPillSize = 'md' | 'sm';

export interface NavyPillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: NavyPillSize;
  loading?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
}

const SIZE_CLASS: Record<NavyPillSize, string> = {
  md: 'h-[44px] px-[var(--s-5)] text-[14px]',
  sm: 'h-[36px] px-[var(--s-4)] text-[13px]',
};

/** Primary navy pill action button with optional inline loading spinner. */
export function NavyPill({
  size = 'md',
  loading = false,
  leading,
  trailing,
  disabled = false,
  type = 'button',
  className,
  children,
  ...rest
}: NavyPillProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? true : undefined}
      className={cn(
        'inline-flex items-center justify-center gap-[var(--s-2)] rounded-[var(--r-chip)]',
        'bg-[var(--ink-900)] text-[var(--ink-on-navy)] font-medium',
        'transition-colors duration-[var(--dur-fast)] ease-[var(--ease)]',
        'hover:bg-[var(--ink-800)] active:scale-[0.98] focus-ring cursor-pointer',
        'disabled:cursor-not-allowed disabled:opacity-60',
        SIZE_CLASS[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : leading}
      <span>{children}</span>
      {trailing}
    </button>
  );
}
