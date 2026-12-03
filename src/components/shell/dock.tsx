'use client';

import { BarChart3, LayoutGrid, Monitor, Table2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export type DockView = 'cards' | 'board' | 'table' | 'chart';

export interface DockProps {
  activeView: DockView;
  onChange: (view: DockView) => void;
  className?: string;
}

const DOCK_ITEMS: ReadonlyArray<{
  view: DockView;
  label: string;
  Icon: typeof LayoutGrid;
}> = [
  { view: 'cards', label: 'Cards view', Icon: LayoutGrid },
  { view: 'board', label: 'Board view', Icon: Monitor },
  { view: 'table', label: 'Table view', Icon: Table2 },
  { view: 'chart', label: 'Chart view', Icon: BarChart3 },
];

/** Floating bottom-centre view-switcher dock. */
export function Dock({ activeView, onChange, className }: DockProps) {
  return (
    <div
      role="toolbar"
      aria-label="View switcher"
      className={cn(
        'glass-chip fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-[var(--s-2)] p-[var(--s-1)]',
        className,
      )}
    >
      {DOCK_ITEMS.map(({ view, label, Icon }) => {
        const isActive = activeView === view;
        return (
          <button
            key={view}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={isActive}
            onClick={() => onChange(view)}
            className={cn(
              'focus-ring inline-flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-[var(--r-chip)] transition-all',
              isActive
                ? 'glass-solid text-[var(--ink-900)]'
                : 'text-[var(--ink-600)] hover:text-[var(--ink-900)]',
            )}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
