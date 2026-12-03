'use client';

import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { AgentDrawer, type AgentEventItem } from '@/components/shell/agent-drawer';
import { Dock, type DockView } from '@/components/shell/dock';
import { type SavedViewItem, type SidebarCounts } from '@/components/shell/nav-config';
import { PageHeader } from '@/components/shell/page-header';
import { Sidebar } from '@/components/shell/sidebar';
import { TopNav } from '@/components/shell/top-nav';
import { useAgentEvents } from '@/lib/events/use-agent-events';

export interface AppShellProps {
  title: string;
  contextLabel?: string;
  counts?: SidebarCounts;
  savedViews?: SavedViewItem[];
  dockView?: DockView;
  onDockChange?: (view: DockView) => void;
  events?: AgentEventItem[];
  runId?: string | null;
  agentDrawerOpen?: boolean;
  onAgentDrawerOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

/** Full glass application shell composing TopNav, Sidebar, PageHeader, Dock, and AgentDrawer. */
export function AppShell({
  title,
  contextLabel,
  counts,
  savedViews,
  dockView,
  onDockChange,
  events,
  runId = null,
  agentDrawerOpen: controlledDrawerOpen,
  onAgentDrawerOpenChange,
  children,
}: AppShellProps) {
  const pathname = usePathname() || '/';
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const [filterValue, setFilterValue] = useState('');
  const agentDrawerOpen = controlledDrawerOpen ?? internalDrawerOpen;
  const setAgentDrawerOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(agentDrawerOpen) : next;
    if (onAgentDrawerOpenChange) {
      onAgentDrawerOpenChange(resolved);
    } else {
      setInternalDrawerOpen(resolved);
    }
  };
  const live = useAgentEvents({ runId, enabled: events === undefined });
  const drawerEvents: AgentEventItem[] =
    events ??
    live.events.map((ev) => ({
      id: String(ev.id),
      ts: ev.ts,
      type: ev.type,
      message: ev.message,
      details: Object.keys(ev.data).length > 0 ? ev.data : undefined,
    }));

  return (
    <div className="flex min-h-screen flex-col p-[var(--s-4)]">
      <div className="glass-tile mb-[var(--s-2)] px-[var(--s-3)] py-1.5 text-center type-sublabel md:hidden">
        Best viewed on desktop (≥1280px)
      </div>

      <TopNav activePath={pathname} onOpenMobileNav={() => setMobileNavOpen(true)} />

      <div className="mx-auto mt-[var(--s-2)] flex w-full max-w-[1680px] flex-1 gap-[var(--panel-gap)]">
        {mobileNavOpen ? (
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 z-40 bg-[var(--ink-900)]/20 lg:hidden"
          />
        ) : null}

        <Sidebar
          activePath={pathname}
          counts={counts}
          savedViews={savedViews}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <main className="flex min-w-0 flex-1 flex-col pb-24">
          <PageHeader
            title={title}
            filterValue={filterValue}
            onFilterChange={setFilterValue}
            agentDrawerOpen={agentDrawerOpen}
            onToggleAgentDrawer={() => setAgentDrawerOpen((prev) => !prev)}
            contextLabel={contextLabel}
          />
          <div className="flex-1">{children}</div>
        </main>
      </div>

      {dockView && onDockChange ? <Dock activeView={dockView} onChange={onDockChange} /> : null}

      <AgentDrawer
        open={agentDrawerOpen}
        onToggle={() => setAgentDrawerOpen((prev) => !prev)}
        events={drawerEvents}
        isStreaming={events === undefined && live.mode === 'realtime'}
        totalTokens={events === undefined ? live.totals.tokens : 0}
        totalCostUsd={events === undefined ? live.totals.costUsd : 0}
      />
    </div>
  );
}
