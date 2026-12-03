import { cn } from '@/lib/cn';

export type EnrichmentStatus =
  | 'verified'
  | 'unverified'
  | 'risky'
  | 'not_found'
  | 'not_configured'
  | 'error';

export interface EnrichmentCellProps {
  status: EnrichmentStatus;
  confidence?: number | null;
  value?: string | null;
  className?: string;
}

const STATUS_META: Record<
  EnrichmentStatus,
  { label: string; dotClass: string }
> = {
  verified: { label: 'verified', dotClass: 'bg-[var(--ok)]' },
  unverified: { label: 'unverified', dotClass: 'bg-[var(--warn)]' },
  risky: { label: 'risky', dotClass: 'bg-[var(--warn)]' },
  not_found: { label: 'not found', dotClass: 'bg-[var(--ink-400)]' },
  not_configured: {
    label: 'not configured',
    dotClass: 'border border-[var(--ink-400)] bg-transparent',
  },
  error: { label: 'error', dotClass: 'bg-[var(--bad)]' },
};

/** Inline enrichment status dot, label, optional value, and 2-decimal confidence. */
export function EnrichmentCell({
  status,
  confidence,
  value,
  className,
}: EnrichmentCellProps) {
  const meta = STATUS_META[status];
  const hasConfidence =
    typeof confidence === 'number' && Number.isFinite(confidence);

  return (
    <div className={cn('flex items-center gap-2 type-table', className)}>
      <span
        aria-hidden="true"
        className={cn('inline-block h-2 w-2 shrink-0 rounded-full', meta.dotClass)}
      />
      <span className="truncate text-[var(--ink-900)]">{value ?? meta.label}</span>
      {value ? <span className="text-[11px] text-[var(--ink-600)]">{meta.label}</span> : null}
      {hasConfidence ? (
        <span className="text-[12px] text-[var(--ink-600)] tnum">
          {Math.max(0, Math.min(1, confidence)).toFixed(2)}
        </span>
      ) : null}
    </div>
  );
}
