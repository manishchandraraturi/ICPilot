import { MoreHorizontal } from 'lucide-react';
import { CircleButton } from '@/components/glass/circle-button';
import { cn } from '@/lib/cn';

export interface FolderPreviewMetric {
  label: string;
  value: string;
  bars?: number[];
}

export interface FolderCardProps {
  title: string;
  subtitle: string;
  glow?: 'purple' | 'red' | 'neutral';
  previewMetrics?: FolderPreviewMetric[];
  onOpen?: () => void;
  onMenuClick?: () => void;
  className?: string;
}

const DEFAULT_PREVIEWS: FolderPreviewMetric[] = [
  { label: 'Activity', value: '—', bars: [40, 75, 55, 90] },
  { label: 'Trend', value: '—', bars: [30, 60, 45, 80] },
];

/** Pinned-view folder card with peeking live mini-sheets and soft bottom-left glow. */
export function FolderCard({
  title,
  subtitle,
  glow = 'purple',
  previewMetrics,
  onOpen,
  onMenuClick,
  className,
}: FolderCardProps) {
  const sheets = (previewMetrics && previewMetrics.length > 0 ? previewMetrics : DEFAULT_PREVIEWS).slice(0, 3);

  return (
    <div className={cn('relative mt-6 w-[220px] h-[110px] shrink-0', className)}>
      {glow !== 'neutral' ? (
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute -bottom-2 left-3 h-14 w-28 rounded-full opacity-50 blur-[24px]',
            glow === 'purple' ? 'bg-[var(--accent-purple-glow)]' : 'bg-[var(--accent-red-glow)]',
          )}
        />
      ) : null}

      <div aria-hidden="true" className="pointer-events-none absolute -top-6 left-4 right-4 flex gap-2">
        {sheets.map((sheet, idx) => (
          <div
            key={`${sheet.label}-${idx}`}
            className={cn(
              'glass-solid w-24 rounded-[12px] px-2.5 py-2 shadow-sm',
              idx === 0 ? '-rotate-3' : idx === 1 ? 'rotate-2 -ml-3 mt-1' : '-rotate-1 -ml-3',
            )}
          >
            <p className="truncate text-[10px] text-[var(--ink-600)]">{sheet.label}</p>
            <p className="text-[12px] font-light text-[var(--ink-900)] tnum">{sheet.value}</p>
            {sheet.bars && sheet.bars.length > 0 ? (
              <div className="mt-1 flex h-3 items-end gap-1">
                {sheet.bars.slice(0, 4).map((bar, bIdx) => (
                  <span
                    key={bIdx}
                    style={{ height: `${Math.max(15, Math.min(100, bar))}%` }}
                    className="w-1.5 rounded-t-[2px] bg-[var(--ink-900)] opacity-70"
                  />
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="glass relative z-10 flex h-full w-full flex-col justify-end rounded-[var(--r-folder)] p-[var(--s-4)]">
        <div className="flex items-end justify-between gap-2">
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              className="focus-ring min-w-0 flex-1 cursor-pointer text-left"
            >
              <p className="truncate type-folder-title">{title}</p>
              <p className="truncate type-sublabel">{subtitle}</p>
            </button>
          ) : (
            <div className="min-w-0 flex-1">
              <p className="truncate type-folder-title">{title}</p>
              <p className="truncate type-sublabel">{subtitle}</p>
            </div>
          )}

          <CircleButton
            label={`Options for ${title}`}
            size="md"
            disabled={!onMenuClick}
            tooltip={onMenuClick ? `Options for ${title}` : 'Folder options available in P16'}
            onClick={onMenuClick}
          >
            <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
          </CircleButton>
        </div>
      </div>
    </div>
  );
}
