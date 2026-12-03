'use client';

import { Copy, Menu, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { CircleButton } from '@/components/glass';
import { TOP_NAV_TABS } from '@/components/shell/nav-config';
import { cn } from '@/lib/cn';

export interface TopNavProps {
  activePath: string;
  onShare?: () => void;
  onHelp?: () => void;
  onCopyLink?: () => void;
  onOpenMobileNav?: () => void;
}

/** Top navigation bar with brand mark, primary tabs, and utility actions. */
export function TopNav({
  activePath,
  onShare,
  onHelp,
  onCopyLink,
  onOpenMobileNav,
}: TopNavProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (onCopyLink) {
      onCopyLink();
      return;
    }
    if (typeof window !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleShare = () => {
    if (onShare) {
      onShare();
      return;
    }
    handleCopy();
  };

  const handleHelp = () => {
    if (onHelp) {
      onHelp();
      return;
    }
    setHelpOpen((prev) => !prev);
  };

  return (
    <header className="relative flex h-[var(--topnav-h)] items-center justify-between px-[var(--s-4)]">
      <div className="flex items-center gap-[var(--s-6)]">
        <div className="flex items-center gap-[var(--s-3)]">
          {onOpenMobileNav ? (
            <CircleButton
              label="Open navigation"
              size="sm"
              className="lg:hidden"
              onClick={onOpenMobileNav}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </CircleButton>
          ) : null}
          <Link href="/" className="focus-ring flex items-center gap-[var(--s-2)] rounded-[8px]">
            <span
              aria-hidden="true"
              className="flex h-[28px] w-[28px] items-center justify-center rounded-[8px] bg-[var(--accent-brand)] text-[var(--ink-on-navy)]"
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 fill-current">
                <rect x="3" y="3" width="4" height="4" rx="1" />
                <rect x="9" y="3" width="4" height="4" rx="1" opacity="0.7" />
                <rect x="3" y="9" width="4" height="4" rx="1" opacity="0.7" />
                <rect x="9" y="9" width="4" height="4" rx="1" />
              </svg>
            </span>
            <span className="text-[14px] font-medium text-[var(--ink-900)]">ICPilot</span>
          </Link>
        </div>

        <nav aria-label="Primary" className="hidden items-center gap-[var(--s-5)] md:flex">
          {TOP_NAV_TABS.map((tab) => {
            const isActive =
              tab.href === '/' ? activePath === '/' : activePath.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                prefetch={false}
                className={cn(
                  'focus-ring rounded-[var(--r-chip)] px-1 py-0.5 text-[14px] transition-colors',
                  isActive
                    ? 'font-medium text-[var(--ink-900)]'
                    : 'font-normal text-[var(--ink-600)] hover:text-[var(--ink-900)]',
                )}
              >
                {tab.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={handleShare}
            className="focus-ring cursor-pointer rounded-[var(--r-chip)] px-1 py-0.5 text-[14px] text-[var(--ink-600)] hover:text-[var(--ink-900)]"
          >
            {copied ? 'Copied' : 'Share'}
          </button>
          <button
            type="button"
            onClick={handleHelp}
            aria-expanded={helpOpen}
            className="focus-ring cursor-pointer rounded-[var(--r-chip)] px-1 py-0.5 text-[14px] text-[var(--ink-600)] hover:text-[var(--ink-900)]"
          >
            Help
          </button>
        </nav>
      </div>

      <div className="flex items-center gap-[var(--s-2)]">
        <CircleButton label="Share view" size="sm" onClick={handleShare}>
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
        </CircleButton>
        <CircleButton label="Copy link" size="sm" onClick={handleCopy}>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        </CircleButton>
      </div>

      {helpOpen ? (
        <div
          role="dialog"
          aria-label="ICPilot Help"
          className="glass-solid absolute top-[var(--topnav-h)] left-[280px] z-40 w-[300px] rounded-[var(--r-callout)] p-[var(--s-4)]"
        >
          <p className="type-card-title">ICPilot Workspace</p>
          <p className="mt-1 type-sublabel">
            Use the sidebar to move from Product Intake and ICP to Cited Leads, Graph, and HITL
            Outreach.
          </p>
        </div>
      ) : null}
    </header>
  );
}
