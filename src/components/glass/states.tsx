import { AlertCircle, Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavyPill } from '@/components/glass/navy-pill';
import { Surface } from '@/components/glass/surface';
import { cn } from '@/lib/cn';

export interface GlassSkeletonProps {
  lines?: number;
  variant?: 'card' | 'rows' | 'metric';
  className?: string;
}

/** Glass shimmer loading placeholder (never a spinner overlay). */
export function GlassSkeleton({
  lines = 4,
  variant = 'card',
  className,
}: GlassSkeletonProps) {
  if (variant === 'metric') {
    return (
      <Surface aria-busy="true" aria-label="Loading" className={cn('p-[var(--s-6)]', className)}>
        <div className="glass-skeleton h-5 w-32" />
        <div className="glass-skeleton mt-4 h-12 w-48" />
        <div className="mt-6 grid grid-cols-2 gap-4">
          <div className="glass-skeleton h-8 w-full" />
          <div className="glass-skeleton h-8 w-full" />
        </div>
      </Surface>
    );
  }

  return (
    <Surface
      aria-busy="true"
      aria-label="Loading"
      className={cn('space-y-3 p-[var(--s-6)]', className)}
    >
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={cn(
            'glass-skeleton',
            variant === 'rows' ? 'h-9 w-full' : idx === 0 ? 'h-5 w-1/3' : 'h-4 w-full',
          )}
        />
      ))}
    </Surface>
  );
}

export interface EmptyStateProps {
  icon?: ReactNode;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/** Glass empty state card with thin line icon, one-sentence message, and optional CTA. */
export function EmptyState({
  icon,
  message,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <Surface
      className={cn(
        'flex flex-col items-center justify-center p-[var(--s-8)] text-center',
        className,
      )}
    >
      <div className="text-[var(--ink-600)]">
        {icon ?? <Inbox className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />}
      </div>
      <p className="mt-3 max-w-md type-sublabel">{message}</p>
      {actionLabel && onAction ? (
        <div className="mt-4">
          <NavyPill size="sm" onClick={onAction}>
            {actionLabel}
          </NavyPill>
        </div>
      ) : null}
    </Surface>
  );
}

export interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  className?: string;
}

/** Glass error state card with plain human message and optional Retry button. */
export function ErrorState({ message, onRetry, className }: ErrorStateProps) {
  return (
    <Surface
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center p-[var(--s-8)] text-center',
        className,
      )}
    >
      <AlertCircle className="h-6 w-6 text-[var(--bad)]" strokeWidth={1.6} aria-hidden="true" />
      <p className="mt-3 max-w-md text-[14px] text-[var(--ink-900)]">{message}</p>
      {onRetry ? (
        <div className="mt-4">
          <NavyPill size="sm" onClick={onRetry}>
            Retry
          </NavyPill>
        </div>
      ) : null}
    </Surface>
  );
}
