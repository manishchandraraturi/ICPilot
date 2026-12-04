'use client';

import { AlertCircle } from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Chip, NavyPill, Surface } from '@/components/glass';
import type { IntakeMessageRecord } from '@/lib/intake/service';

const STARTER_PROMPTS = [
  {
    label: 'Describe core product & features',
    text: 'Our product is [Name], a [one-liner]. Core features include [feature 1, feature 2], capabilities are [capability], and technical constraints are [constraint].',
  },
  {
    label: 'Add reference customer win',
    text: 'A reference customer is [Company] in [Industry] ([Size]), who achieved [measurable outcome].',
  },
  {
    label: 'Define pricing model & ACV range',
    text: 'We price via [model] with tiers [Starter, Growth] and an ACV range of $15,000 to $60,000 USD.',
  },
] as const;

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

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      const trimmed = draft.trim();
      if (!trimmed || sending) return;
      setDraft('');
      void onSend(trimmed);
    }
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
          <div className="glass-tile space-y-3 p-[var(--s-4)]">
            <p className="text-[13px] text-[var(--ink-900)]">
              Tell me what your product does, who your reference customers are, and how you price it.
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((starter) => (
                <Chip
                  key={starter.label}
                  asButton
                  onClick={() => setDraft(starter.text)}
                >
                  {starter.label}
                </Chip>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      const trimmed = draft.trim();
      if (!trimmed || sending) return;
      setDraft('');
      void onSend(trimmed);
    }
  };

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
        <div className="glass-tile mb-[var(--s-3)] flex items-start gap-2 px-[var(--s-3)] py-2 text-[12px] text-[var(--warn)]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {errorMessage.includes('NOT_CONFIGURED')
              ? 'Not configured: add GOOGLE_GENERATIVE_AI_API_KEY to .env.local or use the structured form on the right.'
              : errorMessage}
          </span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <textarea
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g. We built ICPilot, an AI GTM engine with citation-first discovery..."
          className="glass-input w-full resize-none px-3 py-2 text-[13px] text-[var(--ink-900)]"
        />
        <div className="flex items-center justify-between">
          <span className="type-sublabel">Ctrl+Enter to send</span>
          <NavyPill type="submit" disabled={sending || !draft.trim()} aria-busy={sending}>
            {sending ? 'Extracting...' : 'Send'}
          </NavyPill>
        </div>
      </form>
    </Surface>
  );
}
