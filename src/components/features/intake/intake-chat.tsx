'use client';

import { useState, type FormEvent } from 'react';
import { NavyPill, Surface } from '@/components/glass';
import type { IntakeMessageRecord } from '@/lib/intake/service';

export interface IntakeChatProps {
  messages: IntakeMessageRecord[];
  sending?: boolean;
  errorMessage?: string | null;
  onSend: (message: string) => Promise<void> | void;
}

export function IntakeChat({
  messages,
  sending = false,
  errorMessage,
  onSend,
}: IntakeChatProps) {
  const [draft, setDraft] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setDraft('');
    await onSend(trimmed);
  };

  return (
    <Surface variant="card" className="flex h-full flex-col p-[var(--s-5)]">
      <div>
        <h2 className="type-card-title">Product Intake Chat</h2>
        <p className="mt-1 type-sublabel">
          Describe your product in plain language. Extracted fields sync to the form.
        </p>
      </div>

      <div className="my-[var(--s-4)] flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <div className="glass-tile p-[var(--s-4)]">
            <p className="text-[13px] text-[var(--ink-900)]">
              Tell me what your product does, who your reference customers are, and how you price it.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={
                  isUser
                    ? 'ml-8 rounded-[var(--r-md)] bg-[var(--ink-900)] px-[var(--s-3)] py-[var(--s-2)] text-[13px] text-[var(--ink-on-navy)]'
                    : 'glass-solid mr-8 rounded-[var(--r-md)] px-[var(--s-3)] py-[var(--s-2)] text-[13px] text-[var(--ink-900)]'
                }
              >
                {msg.content}
              </div>
            );
          })
        )}
      </div>

      {errorMessage ? (
        <div className="glass-tile mb-[var(--s-3)] px-[var(--s-3)] py-2 text-[12px] text-[var(--warn)]">
          {errorMessage}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <textarea
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. We built ICPilot, an AI GTM engine with citation-first discovery..."
          className="glass-input w-full resize-none px-3 py-2 text-[13px] text-[var(--ink-900)]"
        />
        <div className="flex justify-end">
          <NavyPill type="submit" disabled={sending || !draft.trim()} aria-busy={sending}>
            {sending ? 'Extracting...' : 'Send'}
          </NavyPill>
        </div>
      </form>
    </Surface>
  );
}
