'use client';

import { useState } from 'react';
import { Badge, Chip, NavyPill, Surface, type BadgeTone } from '@/components/glass';
import type { ExpansionKind, ExpansionSegmentRecord } from '@/lib/icp/expansions';
import { ConfidenceRing } from './confidence-ring';

export interface ExpansionSegmentsCardProps {
  icpVersionId: string | null;
  expansions: ExpansionSegmentRecord[];
  busy?: boolean;
  onGenerate: () => Promise<void> | void;
  onDecide: (
    expansionId: string,
    action: 'accept' | 'adjust' | 'dismiss',
    patch?: { segment?: string; kind?: ExpansionKind; reasoning?: string },
  ) => Promise<void> | void;
}

const KIND_LABELS: Record<ExpansionKind, string> = {
  adjacent: 'Adjacent',
  emerging_vertical: 'Emerging Vertical',
  non_obvious: 'Non-Obvious',
};

const STATUS_TONE: Record<ExpansionSegmentRecord['status'], BadgeTone> = {
  suggested: 'info',
  accepted: 'ok',
  adjusted: 'ok',
  dismissed: 'warn',
};

export function ExpansionSegmentsCard({
  icpVersionId,
  expansions,
  busy = false,
  onGenerate,
  onDecide,
}: ExpansionSegmentsCardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftSegment, setDraftSegment] = useState('');
  const [draftReasoning, setDraftReasoning] = useState('');

  const startAdjust = (seg: ExpansionSegmentRecord) => {
    setEditingId(seg.id);
    setDraftSegment(seg.segment);
    setDraftReasoning(seg.reasoning);
  };

  return (
    <Surface variant="card" className="p-[var(--s-5)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="type-card-title">Expansion Segments</h3>
          <Badge tone="info">{expansions.length}</Badge>
        </div>
        <Chip asButton disabled={!icpVersionId || busy} onClick={() => void onGenerate()}>
          Suggest Expansions
        </Chip>
      </div>

      {expansions.length === 0 ? (
        <p className="mt-[var(--s-3)] type-sublabel">
          No expansion segments yet. Click Suggest Expansions to generate adjacent, emerging
          vertical, and non-obvious ICP segments.
        </p>
      ) : (
        <div className="mt-[var(--s-4)] grid grid-cols-1 gap-3 lg:grid-cols-2">
          {expansions.map((seg) => (
            <div key={seg.id} className="glass-tile space-y-2 p-[var(--s-4)]">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[14px] font-medium text-[var(--ink-900)]">
                      {seg.segment}
                    </span>
                    <Badge tone="info">{KIND_LABELS[seg.kind]}</Badge>
                    <Badge tone={STATUS_TONE[seg.status]}>{seg.status}</Badge>
                  </div>
                  <p className="text-[12px] text-[var(--ink-600)]">{seg.reasoning}</p>
                  <p className="type-sublabel">
                    Cited sources: {seg.evidenceSourceIds.length}
                  </p>
                </div>
                <ConfidenceRing confidence={seg.confidence} />
              </div>

              {editingId === seg.id ? (
                <div className="space-y-2 pt-2">
                  <input
                    type="text"
                    value={draftSegment}
                    onChange={(e) => setDraftSegment(e.target.value)}
                    className="glass-input w-full px-2.5 py-1 text-[12px]"
                  />
                  <textarea
                    rows={2}
                    value={draftReasoning}
                    onChange={(e) => setDraftReasoning(e.target.value)}
                    className="glass-input w-full px-2.5 py-1 text-[12px]"
                  />
                  <div className="flex gap-2">
                    <NavyPill
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void onDecide(seg.id, 'adjust', {
                          segment: draftSegment.trim() || undefined,
                          reasoning: draftReasoning.trim() || undefined,
                        });
                        setEditingId(null);
                      }}
                    >
                      Save adjustment
                    </NavyPill>
                    <Chip asButton onClick={() => setEditingId(null)}>
                      Cancel
                    </Chip>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <NavyPill
                    type="button"
                    disabled={busy || seg.status === 'accepted'}
                    onClick={() => void onDecide(seg.id, 'accept')}
                  >
                    Accept
                  </NavyPill>
                  <Chip asButton disabled={busy} onClick={() => startAdjust(seg)}>
                    Adjust
                  </Chip>
                  <Chip
                    asButton
                    disabled={busy || seg.status === 'dismissed'}
                    onClick={() => void onDecide(seg.id, 'dismiss')}
                  >
                    Dismiss
                  </Chip>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Surface>
  );
}
