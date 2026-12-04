'use client';

import { useState, type ReactNode } from 'react';
import { Badge, NavyPill, Surface } from '@/components/glass';
import type { IcpEvidenceItem } from '@/lib/icp/confidence';
import { ConfidenceRing } from './confidence-ring';

export interface IcpCardItem {
  summary: ReactNode;
  confidence: number;
  rationale: string;
  evidence: IcpEvidenceItem[];
}

export interface IcpFieldCardProps {
  title: string;
  items: IcpCardItem[];
  onRemove?: (index: number) => void;
  addForm?: ReactNode;
}

export function IcpFieldCard({ title, items, onRemove, addForm }: IcpFieldCardProps) {
  const [showAdd, setShowAdd] = useState(false);

  return (
    <Surface variant="card" className="p-[var(--s-5)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="type-card-title">{title}</h3>
          <Badge tone="info">{items.length}</Badge>
        </div>
        {addForm ? (
          <NavyPill type="button" onClick={() => setShowAdd((prev) => !prev)}>
            {showAdd ? 'Cancel' : 'Add'}
          </NavyPill>
        ) : null}
      </div>

      {showAdd && addForm ? <div className="mt-[var(--s-3)]">{addForm}</div> : null}

      <div className="mt-[var(--s-4)] space-y-2.5">
        {items.length === 0 ? (
          <p className="type-sublabel">No items in this dimension.</p>
        ) : (
          items.map((item, idx) => (
            <div key={idx} className="glass-tile p-[var(--s-3)]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 text-[13px] text-[var(--ink-900)]">
                  {item.summary}
                </div>
                <div className="flex items-center gap-2">
                  <ConfidenceRing confidence={item.confidence} />
                  {onRemove && items.length > 1 ? (
                    <button
                      type="button"
                      aria-label={`Remove ${title} item ${idx + 1}`}
                      onClick={() => onRemove(idx)}
                      className="text-[14px] text-[var(--ink-600)] hover:text-[var(--ink-900)]"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
              </div>

              <details className="mt-2 text-[12px] text-[var(--ink-600)]">
                <summary className="cursor-pointer select-none">Rationale &amp; evidence</summary>
                <p className="mt-1 text-[var(--ink-900)]">{item.rationale}</p>
                {item.evidence.length > 0 ? (
                  <ul className="mt-1 space-y-1">
                    {item.evidence.map((ev, eIdx) => (
                      <li key={eIdx} className="text-[11px] text-[var(--ink-600)]">
                        [{ev.kind}:{ev.ref}] &ldquo;{ev.quote}&rdquo;
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[11px] text-[var(--warn)]">
                    No verified intake quote (confidence capped at 0.30).
                  </p>
                )}
              </details>
            </div>
          ))
        )}
      </div>
    </Surface>
  );
}
