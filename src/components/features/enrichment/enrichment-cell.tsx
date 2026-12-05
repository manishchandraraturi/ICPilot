import { Badge } from '@/components/glass';
import type { EnrichmentStatus } from '@/lib/enrichment';

export interface EnrichmentCellProps {
  status: EnrichmentStatus;
  confidence?: number | null;
  mxValid?: boolean | null;
  value?: string | null;
}

export function EnrichmentCell({ status, confidence, mxValid, value }: EnrichmentCellProps) {
  const tone =
    status === 'verified'
      ? 'ok'
      : status === 'risky'
        ? 'warn'
        : status === 'unverified'
          ? 'info'
          : 'navy';

  const pct = confidence !== null && confidence !== undefined ? Math.round(confidence * 100) : null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      {value ? <span className="text-[var(--text-primary)]">{value}</span> : null}
      <Badge tone={tone}>{status}</Badge>
      {pct !== null ? <span className="text-[var(--text-secondary)]">{pct}%</span> : null}
      {mxValid === true ? <Badge tone="ok">MX ok</Badge> : null}
      {mxValid === false ? <Badge tone="bad">No MX</Badge> : null}
    </div>
  );
}
