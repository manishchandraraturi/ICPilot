'use client';

import { Badge, Surface } from '@/components/glass';
import type {
  DisplacementOpportunityItem,
  JobReqEvaluationItem,
} from '@/lib/signals/reasoning';

export interface GraphReasoningCardsProps {
  jobReqEvaluations: JobReqEvaluationItem[];
  displacementOpportunities: DisplacementOpportunityItem[];
}

export function GraphReasoningCards({
  jobReqEvaluations,
  displacementOpportunities,
}: GraphReasoningCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Surface className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Likely Evaluating (Job Requisitions)
          </h2>
          <Badge tone="info">{jobReqEvaluations.length}</Badge>
        </div>
        {jobReqEvaluations.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            No job requisition evaluation signals detected yet.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {jobReqEvaluations.map((item) => (
              <li
                key={item.signalId}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {item.companyName}
                  </span>
                  <Badge tone="ok">likely evaluating</Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{item.reasoning}</p>
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-xs underline text-[var(--text-primary)]"
                >
                  View evidence
                </a>
              </li>
            ))}
          </ul>
        )}
      </Surface>

      <Surface className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Likely Displacement Opportunities
          </h2>
          <Badge tone="warn">{displacementOpportunities.length}</Badge>
        </div>
        {displacementOpportunities.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            No renewal or churn displacement signals detected yet.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {displacementOpportunities.map((item) => (
              <li
                key={item.signalId}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {item.companyName}
                  </span>
                  <Badge tone="warn">{item.competitorName}</Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{item.reasoning}</p>
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-xs underline text-[var(--text-primary)]"
                >
                  View evidence
                </a>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </div>
  );
}
