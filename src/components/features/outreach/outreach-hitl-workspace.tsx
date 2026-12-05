'use client';

import { useState } from 'react';
import { Badge, Chip, NavyPill, Surface } from '@/components/glass';
import type {
  OutreachCandidateLead,
  OutreachMessageStatus,
  OutreachQueueItem,
} from '@/lib/outreach';
import { OutreachMessageDetail } from './outreach-message-detail';

export interface OutreachHitlWorkspaceProps {
  initialMessages: OutreachQueueItem[];
  candidateLeads: OutreachCandidateLead[];
}

export function OutreachHitlWorkspace({
  initialMessages,
  candidateLeads,
}: OutreachHitlWorkspaceProps) {
  const [messages, setMessages] = useState<OutreachQueueItem[]>(initialMessages);
  const [filter, setFilter] = useState<'all' | 'needs_review' | 'approved' | 'rejected'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialMessages[0]?.id ?? null);
  const [selectedLeadId, setSelectedLeadId] = useState<string>(candidateLeads[0]?.leadId ?? '');
  const [generating, setGenerating] = useState(false);
  const [genMessage, setGenMessage] = useState<string | null>(null);

  const filtered = messages.filter((m) => (filter === 'all' ? true : m.status === filter));
  const selected = filtered.find((m) => m.id === selectedId) ?? filtered[0] ?? null;

  function handleUpdated(id: string, status: OutreachMessageStatus) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)));
  }

  async function handleGenerate() {
    if (!selectedLeadId) return;
    setGenerating(true);
    setGenMessage(null);
    try {
      const res = await fetch('/api/outreach/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: [selectedLeadId], stepCount: 5 }),
      });
      const json = await res.json();
      if (!res.ok) {
        setGenMessage(json?.error?.message ?? 'Generation failed.');
        return;
      }
      setGenMessage(`Generated ${json?.data?.generatedCount ?? 1} sequence(s). Refresh to review.`);
    } catch {
      setGenMessage('Network error generating sequence.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-4">
      <Surface className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'needs_review', 'approved', 'rejected'] as const).map((tab) => (
            <Chip key={tab} asButton onClick={() => setFilter(tab)}>
              {tab}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {candidateLeads.length > 0 ? (
            <select
              aria-label="Select lead for sequence generation"
              value={selectedLeadId}
              onChange={(e) => setSelectedLeadId(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              {candidateLeads.map((l) => (
                <option key={l.leadId} value={l.leadId}>
                  {l.companyName}
                </option>
              ))}
            </select>
          ) : null}
          {genMessage ? <span className="text-xs text-[var(--text-secondary)]">{genMessage}</span> : null}
          <NavyPill
            type="button"
            size="sm"
            onClick={handleGenerate}
            disabled={generating || !selectedLeadId}
          >
            {generating ? 'Generating…' : 'Generate Sequence'}
          </NavyPill>
        </div>
      </Surface>

      {filtered.length === 0 ? (
        <Surface className="p-6">
          <p className="text-xs text-[var(--text-secondary)]">
            No outreach messages in this queue yet. Select a lead and click Generate Sequence.
          </p>
        </Surface>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            {filtered.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className="w-full text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {m.companyName} · Step {m.stepIndex} ({m.channel})
                  </span>
                  <Badge tone={m.status === 'approved' ? 'ok' : m.status === 'rejected' ? 'bad' : 'warn'}>
                    {m.status}
                  </Badge>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {m.personName ?? 'Buyer'} · {m.variantId}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {selected ? (
              <OutreachMessageDetail
                key={selected.id}
                message={selected}
                onUpdated={handleUpdated}
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
