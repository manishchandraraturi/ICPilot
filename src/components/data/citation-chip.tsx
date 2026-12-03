'use client';

import * as Popover from '@radix-ui/react-popover';
import { ExternalLink } from 'lucide-react';

export interface CitationChipProps {
  index: number;
  quote: string;
  url: string;
  fetchedAt: string;
  verified: boolean;
}

/** Inline citation chip [n] opening a glass popover with quote, URL, and verification badge. */
export function CitationChip({
  index,
  quote,
  url,
  fetchedAt,
  verified,
}: CitationChipProps) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Citation ${index}`}
          className="glass-chip glass-interactive focus-ring inline-flex h-6 cursor-pointer items-center px-2 text-[11px] font-medium text-[var(--ink-900)] tnum"
        >
          [{index}]
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="glass-solid z-50 w-72 rounded-[var(--r-callout)] p-[var(--s-3)] shadow-[var(--shadow-float)] focus:outline-none"
        >
          <p className="text-[12px] leading-[18px] text-[var(--ink-900)]">
            &ldquo;{quote}&rdquo;
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex items-center gap-1 truncate text-[var(--info)] hover:underline"
            >
              <span className="truncate">{url}</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
            {verified ? (
              <span className="shrink-0 font-medium text-[var(--ok)]">verified ✓</span>
            ) : (
              <span className="shrink-0 font-medium text-[var(--warn)]">unverified</span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-[var(--ink-600)] tnum">Fetched: {fetchedAt}</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
