'use client';

import { useState } from 'react';
import { Badge, Chip, NavyPill, Surface } from '@/components/glass';
import type { OutreachQueueItem } from '@/lib/outreach';

export interface OutreachMessageDetailProps {
  message: OutreachQueueItem;
  onUpdated: (id: string, status: OutreachQueueItem['status']) => void;
}

export function OutreachMessageDetail({ message, onUpdated }: OutreachMessageDetailProps) {
  const [subject, setSubject] = useState(message.subject ?? '');
  const [body, setBody] = useState(message.body);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function submitAction(action: 'approve' | 'edit' | 'reject') {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/outreach/messages/${message.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ...(action === 'edit'
            ? { subject: message.channel === 'email' ? subject : null, body }
            : {}),
          ...(action === 'reject' ? { reason } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback(json?.error?.message ?? 'Action failed.');
        return;
      }
      onUpdated(message.id, json?.data?.status ?? (action === 'reject' ? 'rejected' : 'approved'));
      setFeedback(`Updated: ${action}`);
    } catch {
      setFeedback('Network error updating message.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Surface className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-medium text-[var(--text-primary)]">
            {message.companyName} · {message.personName ?? 'Buyer'}
          </div>
          <div className="text-xs text-[var(--text-secondary)]">
            Step {message.stepIndex} ({message.channel}) · {message.variantId}
          </div>
        </div>
        <Badge
          tone={
            message.status === 'approved'
              ? 'ok'
              : message.status === 'rejected'
                ? 'bad'
                : 'warn'
          }
        >
          {message.status}
        </Badge>
      </div>

      {message.channel === 'linkedin' ? (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-2.5 text-xs text-[var(--text-secondary)]">
          LinkedIn steps are manual rep tasks: approve copy here, then open LinkedIn profile and paste.
        </div>
      ) : null}

      {message.channel === 'email' ? (
        <div className="space-y-1">
          <label className="text-xs text-[var(--text-secondary)]" htmlFor="outreach-subject">
            Subject
          </label>
          <input
            id="outreach-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          />
        </div>
      ) : null}

      <div className="space-y-1">
        <label className="text-xs text-[var(--text-secondary)]" htmlFor="outreach-body">
          Message Copy
        </label>
        <textarea
          id="outreach-body"
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 text-xs text-[var(--text-primary)]"
        />
      </div>

      {message.signals.length > 0 ? (
        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--text-primary)]">Cited Signals</div>
          <ul className="space-y-1.5">
            {message.signals.map((sig) => (
              <li
                key={sig.id}
                className="rounded-lg border border-[var(--warn)] bg-[var(--warn-tint)] p-2 text-xs space-y-1"
              >
                <div className="font-medium text-[var(--text-primary)]">{sig.title}</div>
                {sig.quote ? (
                  <div className="text-[var(--text-secondary)]">{sig.quote}</div>
                ) : null}
                <a
                  href={sig.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-[var(--text-primary)]"
                >
                  View source
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {message.riskFlags.length > 0 ? (
        <div className="rounded-lg border border-[var(--bad)] bg-[var(--surface-1)] p-2.5 space-y-1">
          <div className="text-xs font-medium text-[var(--bad)]">Risk Flags</div>
          <ul className="list-disc pl-4 text-xs text-[var(--text-secondary)]">
            {message.riskFlags.map((rf) => (
              <li key={rf}>{rf}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center gap-2">
          <NavyPill type="button" size="sm" onClick={() => submitAction('approve')} disabled={busy}>
            Approve
          </NavyPill>
          <Chip asButton onClick={() => submitAction('edit')} disabled={busy}>
            Edit &amp; Approve
          </Chip>
          <Chip asButton onClick={() => submitAction('reject')} disabled={busy || !reason.trim()}>
            Reject
          </Chip>
          {feedback ? <span className="text-xs text-[var(--text-secondary)]">{feedback}</span> : null}
        </div>
        <input
          type="text"
          placeholder="Rejection reason (required to reject)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
        />
      </div>
    </Surface>
  );
}
