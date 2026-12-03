'use client';

import {
  Bell,
  ChevronDown,
  ChevronRight,
  Database,
  Filter,
  Hexagon,
  Home,
  Info,
  PieChart,
  Plus,
  Search,
  Sun,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge, CircleButton, NavyPill } from '@/components/glass';
import {
  WORKSPACE_GROUPS,
  type SavedViewItem,
  type SidebarCounts,
} from '@/components/shell/nav-config';
import { cn } from '@/lib/cn';

export interface SidebarProps {
  activePath: string;
  counts?: SidebarCounts;
  savedViews?: SavedViewItem[];
  userInitials?: string;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onQuickAdd?: () => void;
  onCreateView?: () => void;
  onFeedback?: () => void;
  onHelp?: () => void;
}

/** Glass sidebar mirroring ref-4 and ref-6 with responsive rail and drawer modes. */
export function Sidebar({
  activePath,
  counts = {},
  savedViews = [],
  userInitials = 'IC',
  mobileOpen = false,
  onCloseMobile,
  onQuickAdd,
  onCreateView,
  onFeedback,
  onHelp,
}: SidebarProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [onlyWithCounts, setOnlyWithCounts] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(true);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    setup: true,
    discover: true,
    engage: true,
    insights: true,
  });
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const normalizedQuery = query.trim().toLowerCase();
  const pendingApprovals = counts.pendingApprovals ?? 0;

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  return (
    <aside
      aria-label="Sidebar navigation"
      className={cn(
        'glass flex h-full shrink-0 flex-col justify-between p-[var(--s-4)] transition-all duration-[var(--dur)] ease-[var(--ease)]',
        'lg:w-[72px] xl:w-[232px] 2xl:w-[var(--sidebar-w)]',
        mobileOpen
          ? 'fixed inset-y-4 left-4 z-50 flex w-[var(--sidebar-w)]'
          : 'hidden lg:flex',
      )}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-[var(--s-4)] overflow-y-auto pr-0.5">
        <div className="flex items-center gap-[var(--s-2)] lg:justify-center xl:justify-start">
          <div className="glass-chip flex h-[40px] flex-1 items-center gap-[var(--s-2)] px-[var(--s-3)] lg:hidden xl:flex">
            <Search className="h-4 w-4 shrink-0 text-[var(--ink-600)]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search components…"
              aria-label="Search components"
              className="w-full bg-transparent text-[13px] text-[var(--ink-900)] placeholder:text-[var(--ink-600)] focus:outline-none"
            />
          </div>
          <CircleButton
            label={onlyWithCounts ? 'Show all items' : 'Filter active counts'}
            size="lg"
            active={onlyWithCounts}
            onClick={() => {
              if (query) {
                setQuery('');
              } else {
                setOnlyWithCounts((prev) => !prev);
              }
            }}
          >
            <Filter className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          </CircleButton>
        </div>

        <div className="grid grid-cols-2 gap-[var(--s-2)] lg:grid-cols-1 xl:grid-cols-2">
          <Link
            href="/"
            prefetch={false}
            onClick={onCloseMobile}
            title="Home"
            className={cn(
              'focus-ring flex h-[64px] flex-col items-center justify-center gap-1 text-[12px] text-[var(--ink-900)] transition-colors',
              activePath === '/' ? 'glass-solid rounded-[var(--r-tile)] font-medium' : 'glass-tile',
            )}
          >
            <Home className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
            <span className="lg:hidden xl:inline">Home</span>
          </Link>
          <Link
            href="/dashboard"
            prefetch={false}
            onClick={onCloseMobile}
            title="Dashboard"
            className={cn(
              'focus-ring flex h-[64px] flex-col items-center justify-center gap-1 text-[12px] text-[var(--ink-900)] transition-colors',
              activePath.startsWith('/dashboard')
                ? 'glass-solid rounded-[var(--r-tile)] font-medium'
                : 'glass-tile',
            )}
          >
            <PieChart className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
            <span className="lg:hidden xl:inline">Dashboard</span>
          </Link>
        </div>

        <nav aria-label="Workspace" className="flex flex-col gap-[var(--s-2)] text-[14px]">
          <div className="flex items-center justify-between px-1 lg:hidden xl:flex">
            <button
              type="button"
              onClick={() => setWorkspaceOpen((prev) => !prev)}
              aria-expanded={workspaceOpen}
              className="focus-ring flex cursor-pointer items-center gap-1.5 font-medium text-[var(--ink-900)]"
            >
              {workspaceOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-600)]" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[var(--ink-600)]" aria-hidden="true" />
              )}
              <span>Workspace</span>
            </button>
            <CircleButton
              label="Quick add"
              size="sm"
              disabled={!onQuickAdd}
              tooltip={onQuickAdd ? 'Quick add' : 'Available in P4'}
              onClick={onQuickAdd}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </CircleButton>
          </div>

          {workspaceOpen
            ? WORKSPACE_GROUPS.map((group) => {
                const isGroupOpen = openGroups[group.id] ?? true;
                const visibleItems = group.items.filter((item) => {
                  const itemCount = item.badgeKey ? (counts[item.badgeKey] ?? 0) : 0;
                  if (onlyWithCounts && itemCount <= 0) {
                    return false;
                  }
                  if (normalizedQuery && !item.label.toLowerCase().includes(normalizedQuery)) {
                    return false;
                  }
                  return true;
                });

                if (visibleItems.length === 0) {
                  return null;
                }

                return (
                  <div key={group.id} className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      aria-expanded={isGroupOpen}
                      className="focus-ring flex cursor-pointer items-center gap-1.5 px-1 py-1 text-[13px] text-[var(--ink-600)] hover:text-[var(--ink-900)] lg:hidden xl:flex"
                    >
                      {isGroupOpen ? (
                        <ChevronDown className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{group.label}</span>
                    </button>

                    {isGroupOpen
                      ? visibleItems.map((item) => {
                          const isActive =
                            activePath === item.href || activePath.startsWith(`${item.href}/`);
                          const count = item.badgeKey ? (counts[item.badgeKey] ?? 0) : 0;
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              prefetch={false}
                              onClick={onCloseMobile}
                              title={item.label}
                              className={cn(
                                'focus-ring relative flex items-center justify-between rounded-[var(--r-chip)] py-1.5 pl-5 pr-2 text-[14px] transition-colors lg:justify-center lg:px-1 xl:justify-between xl:pl-5 xl:pr-2',
                                isActive
                                  ? 'font-medium text-[var(--ink-900)]'
                                  : 'font-normal text-[var(--ink-600)] hover:text-[var(--ink-900)]',
                              )}
                            >
                              {isActive ? (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-1.5 top-1/2 h-4 w-1 -translate-y-1/2 rounded-full bg-[var(--ink-900)]"
                                />
                              ) : null}
                              <span className="truncate lg:hidden xl:inline">{item.label}</span>
                              {count > 0 ? <Badge>{count}</Badge> : null}
                            </Link>
                          );
                        })
                      : null}
                  </div>
                );
              })
            : null}

          <div className="mt-1 flex items-center justify-between px-1 pt-1 lg:hidden xl:flex">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="flex h-[28px] w-[28px] items-center justify-center rounded-[8px] bg-[var(--glass-3)]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-[var(--ink-900)]" fill="none">
                  <polyline
                    points="3,17 8,11 13,14 21,6"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="text-[14px] text-[var(--ink-900)]">Saved views</span>
            </div>
            <CircleButton
              label="Create saved view"
              size="sm"
              disabled={!onCreateView}
              tooltip={onCreateView ? 'Create saved view' : 'Saved views available in P16'}
              onClick={onCreateView}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </CircleButton>
          </div>

          {savedViews.map((view) => (
            <Link
              key={view.id}
              href={view.href}
              onClick={onCloseMobile}
              className="focus-ring truncate rounded-[var(--r-chip)] py-1 pl-9 pr-2 text-[13px] text-[var(--ink-600)] hover:text-[var(--ink-900)] lg:hidden xl:block"
            >
              {view.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-[var(--s-4)] flex flex-col gap-[var(--s-3)]">
        <div className="flex items-center justify-between gap-1 lg:flex-col xl:flex-row">
          <CircleButton label="Theme toggle" size="lg" disabled tooltip="Coming in P20">
            <Sun className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
          </CircleButton>
          <CircleButton
            label="Data sources"
            size="lg"
            onClick={() => router.push('/enrichment')}
          >
            <Database className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
          </CircleButton>
          <CircleButton label="Settings" size="lg" onClick={() => router.push('/settings')}>
            <Hexagon className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
          </CircleButton>
          <CircleButton
            label="Help and info"
            size="lg"
            onClick={() => {
              if (onHelp) {
                onHelp();
              } else {
                router.push('/settings');
              }
            }}
          >
            <Info className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
          </CircleButton>
        </div>

        <div className="lg:hidden xl:block">
          <NavyPill
            size="md"
            className="w-full"
            onClick={() => {
              if (onFeedback) {
                onFeedback();
              } else {
                setFeedbackOpen((prev) => !prev);
              }
            }}
          >
            Provide feedback
          </NavyPill>
          {feedbackOpen ? (
            <p className="mt-2 rounded-[var(--r-tile)] bg-[var(--glass-2)] p-2 text-[12px] text-[var(--ink-600)]">
              Feedback logging connects in P2.
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between px-1 lg:justify-center xl:justify-between">
          <div className="flex items-center gap-[var(--s-2)]">
            <span
              aria-label="User avatar"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[var(--r-chip)] bg-[var(--ink-900)] text-[12px] font-medium text-[var(--ink-on-navy)]"
            >
              {userInitials}
            </span>
          </div>
          <div className="relative lg:hidden xl:block">
            <CircleButton label="Pending approvals" size="md" onClick={() => router.push('/outreach')}>
              <Bell className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
            </CircleButton>
            {pendingApprovals > 0 ? (
              <span
                aria-label="Pending approval notifications"
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--accent-red-glow)]"
              />
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  );
}
