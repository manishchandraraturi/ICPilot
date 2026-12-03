'use client';

import {
  ArrowLeft,
  ChevronDown,
  Download,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { CircleButton } from '@/components/glass';

export interface PageHeaderProps {
  title: string;
  filterValue?: string;
  onFilterChange?: (value: string) => void;
  onBack?: () => void;
  onRefresh?: () => void;
  onDownload?: () => void;
  onShare?: () => void;
  agentDrawerOpen?: boolean;
  onToggleAgentDrawer?: () => void;
  contextLabel?: string;
  onClearContext?: () => void;
}

/** Page header with back button, title, borderless filter input, actions, and context pill. */
export function PageHeader({
  title,
  filterValue = '',
  onFilterChange,
  onBack,
  onRefresh,
  onDownload,
  onShare,
  agentDrawerOpen = false,
  onToggleAgentDrawer,
  contextLabel,
  onClearContext,
}: PageHeaderProps) {
  const router = useRouter();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    router.back();
  };

  return (
    <div className="flex min-h-[var(--header-h)] flex-wrap items-center justify-between gap-[var(--s-4)] py-[var(--s-3)]">
      <div className="flex items-center gap-[var(--s-3)]">
        <CircleButton label="Go back" size="lg" onClick={handleBack}>
          <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
        </CircleButton>
        <h1 className="type-page-title">{title}</h1>
      </div>

      <div className="flex min-w-[220px] flex-1 max-w-[360px] items-center border-b border-[var(--glass-border)] pb-1.5">
        <input
          type="search"
          value={filterValue}
          onChange={(e) => onFilterChange?.(e.target.value)}
          placeholder="Drop a filter here (or any component)"
          aria-label="Filter view"
          className="w-full bg-transparent text-[13px] text-[var(--ink-900)] placeholder:text-[var(--ink-600)] focus:outline-none"
        />
        <Search className="h-4 w-4 shrink-0 text-[var(--ink-600)]" aria-hidden="true" />
      </div>

      <div className="flex items-center gap-[var(--s-2)]">
        <button
          type="button"
          onClick={onRefresh}
          disabled={!onRefresh}
          title={onRefresh ? 'Refresh view' : 'No live data source on this view'}
          className="glass-chip glass-interactive focus-ring inline-flex h-[40px] cursor-pointer items-center gap-[var(--s-2)] px-[var(--s-4)] text-[14px] text-[var(--ink-900)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span>Refresh</span>
          <RefreshCw className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        </button>

        <CircleButton
          label="Download"
          size="lg"
          disabled={!onDownload}
          tooltip={onDownload ? 'Download CSV' : 'Export available on data views'}
          onClick={onDownload}
        >
          <Download className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
        </CircleButton>

        <CircleButton
          label="Share"
          size="lg"
          disabled={!onShare}
          tooltip={onShare ? 'Share view' : 'Share available on saved views'}
          onClick={onShare}
        >
          <Share2 className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
        </CircleButton>

        <CircleButton
          label="Toggle Agent Thinking"
          size="lg"
          active={agentDrawerOpen}
          aria-expanded={agentDrawerOpen}
          onClick={onToggleAgentDrawer}
        >
          <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
        </CircleButton>

        {contextLabel ? (
          <div className="flex items-center gap-[var(--s-2)]">
            <span className="inline-flex h-[40px] items-center gap-[var(--s-2)] rounded-[var(--r-chip)] bg-[var(--ink-900)] px-[var(--s-4)] text-[13px] font-medium text-[var(--ink-on-navy)]">
              <span>{contextLabel}</span>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            {onClearContext ? (
              <CircleButton label="Clear context" size="sm" onClick={onClearContext}>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </CircleButton>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
