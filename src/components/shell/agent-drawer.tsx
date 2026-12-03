'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Globe,
  MessageSquare,
  Network,
  PanelRightOpen,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { Badge, CircleButton, type BadgeTone } from '@/components/glass';
import { cn } from '@/lib/cn';

const EVENT_TONE_MAP: Record<string, BadgeTone> = {
  reason: 'info',
  search: 'info',
  fetch: 'info',
  cite_ok: 'ok',
  cite_reject: 'warn',
  graph: 'info',
  enrich: 'info',
  validate: 'ok',
  meter: 'info',
  agent_msg: 'info',
  approval: 'ok',
  error: 'bad',
};

function renderEventIcon(type: string) {
  const cls = 'h-3 w-3 shrink-0';
  switch (type) {
    case 'search':
      return <Search className={cls} aria-hidden="true" />;
    case 'fetch':
      return <Globe className={cls} aria-hidden="true" />;
    case 'cite_ok':
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case 'cite_reject':
      return <AlertTriangle className={cls} aria-hidden="true" />;
    case 'graph':
      return <Network className={cls} aria-hidden="true" />;
    case 'enrich':
      return <UserPlus className={cls} aria-hidden="true" />;
    case 'validate':
    case 'approval':
      return <ShieldCheck className={cls} aria-hidden="true" />;
    case 'meter':
      return <Coins className={cls} aria-hidden="true" />;
    case 'agent_msg':
      return <MessageSquare className={cls} aria-hidden="true" />;
    case 'error':
      return <XCircle className={cls} aria-hidden="true" />;
    default:
      return <Sparkles className={cls} aria-hidden="true" />;
  }
}

export interface AgentEventItem {
  id: string;
  ts: string;
  type: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface AgentDrawerProps {
  open: boolean;
  onToggle: () => void;
  events?: AgentEventItem[];
  isStreaming?: boolean;
  totalTokens?: number;
  totalCostUsd?: number;
}

/** Collapsible right-hand Agent Thinking drawer shell (wired to Realtime in P3). */
export function AgentDrawer({
  open,
  onToggle,
  events = [],
  isStreaming = false,
  totalTokens = 0,
  totalCostUsd = 0,
}: AgentDrawerProps) {
  if (!open) {
    return (
      <div className="fixed right-4 top-1/2 z-30 -translate-y-1/2">
        <button
          type="button"
          onClick={onToggle}
          aria-label="Open Agent Thinking drawer"
          title="Agent Thinking"
          className="glass glass-interactive focus-ring relative flex h-[120px] w-[40px] cursor-pointer flex-col items-center justify-center gap-2 text-[var(--ink-900)]"
        >
          <PanelRightOpen className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          {isStreaming ? (
            <span
              aria-label="Agent streaming active"
              className="h-2 w-2 rounded-full bg-[var(--ok)]"
            />
          ) : null}
        </button>
      </div>
    );
  }

  return (
    <aside
      role="complementary"
      aria-label="Agent Thinking"
      className={cn(
        'glass fixed bottom-4 right-4 top-[calc(var(--topnav-h)+var(--s-4))] z-40 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col p-[var(--s-4)]',
      )}
    >
      <div className="flex items-center justify-between border-b border-[var(--glass-divider)] pb-[var(--s-3)]">
        <div className="flex items-center gap-[var(--s-2)]">
          <Sparkles className="h-4 w-4 text-[var(--ink-900)]" strokeWidth={1.6} aria-hidden="true" />
          <h2 className="type-card-title">Agent Thinking</h2>
          {isStreaming ? <Badge tone="ok">Live</Badge> : null}
        </div>
        <CircleButton label="Close Agent Thinking drawer" size="sm" onClick={onToggle}>
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </CircleButton>
      </div>

      <div className="my-[var(--s-3)] flex-1 space-y-2 overflow-y-auto pr-1">
        {events.length === 0 ? (
          <div className="glass-tile p-[var(--s-4)] text-center">
            <p className="type-sublabel">No agent events yet.</p>
          </div>
        ) : (
          events.map((event) => (
            <div key={event.id} className="glass-tile p-[var(--s-3)]">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={EVENT_TONE_MAP[event.type] ?? 'info'}>
                  <span className="inline-flex items-center gap-1">
                    {renderEventIcon(event.type)}
                    {event.type}
                  </span>
                </Badge>
                <span className="type-axis tnum">{event.ts}</span>
              </div>
              <p className="mt-1.5 text-[13px] leading-[18px] text-[var(--ink-900)]">
                {event.message}
              </p>
              {event.details ? (
                <details className="mt-2 text-[12px] text-[var(--ink-600)]">
                  <summary className="cursor-pointer select-none">Details</summary>
                  <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-[11px]">
                    {JSON.stringify(event.details, null, 2)}
                  </pre>
                </details>
              ) : null}
            </div>
          ))
        )}
      </div>

      <footer className="flex items-center justify-between border-t border-[var(--glass-divider)] pt-[var(--s-3)] type-sublabel tnum">
        <span>Tokens: {totalTokens.toLocaleString('en-US')}</span>
        <span>Cost: ${totalCostUsd.toFixed(4)}</span>
      </footer>
    </aside>
  );
}
