import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type CircleButtonSize = 'sm' | 'md' | 'lg';

export interface CircleButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  label: string;
  size?: CircleButtonSize;
  active?: boolean;
  tooltip?: string;
  children: ReactNode;
}

const SIZE_CLASS: Record<CircleButtonSize, string> = {
  sm: 'h-[28px] w-[28px]',
  md: 'h-[36px] w-[36px]',
  lg: 'h-[40px] w-[40px]',
};

/** Circular glass icon button with required accessible label. */
export function CircleButton({
  label,
  size = 'md',
  active = false,
  tooltip,
  disabled = false,
  className,
  children,
  ...rest
}: CircleButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={tooltip ?? label}
      disabled={disabled}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[var(--r-chip)] text-[var(--ink-900)]',
        'glass-interactive focus-ring cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
        active ? 'glass-solid' : 'glass-chip',
        SIZE_CLASS[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
