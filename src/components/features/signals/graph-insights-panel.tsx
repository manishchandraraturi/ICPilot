'use client';

import { Badge, Surface } from '@/components/glass';
import type {
  DisplacementOpportunityItem,
  JobReqEvaluationItem,
} from '@/lib/signals/reasoning';

export interface GraphInsightsPanelProps {
  jobReqEvaluations: JobReqEvaluationItem[];
  displacementOpportunities: DisplacementOpportunityItem[];
}

export function GraphInsightsPanel({
  jobReqEvaluations,
  displacementOpportunities,
}: GraphInsightsPanelProps) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Surface className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Likely Buyer Evaluation Cycles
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
                key={item.companyId}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {item.company}
                  </span>
                  <Badge tone={item.stage === 'likely_evaluating' ? 'ok' : 'info'}>
                    {item.stage === 'likely_evaluating' ? 'Likely evaluating' : 'Possible evaluation'}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {item.relevantJobs} relevant job posting(s)
                  {item.corroborating.length > 0
                    ? ` · Corroborating: ${item.corroborating.join(', ')}`
                    : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  {item.evidence.map((ev) => (
                    <a
                      key={`${item.companyId}-${ev.url}-${ev.title}`}
                      href={ev.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs underline text-[var(--text-primary)]"
                    >
                      {ev.title}
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Surface>

      <Surface className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Competitor Displacement Opportunities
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
                key={`${item.companyId}-${item.competitor}`}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {item.company}
                  </span>
                  <Badge tone="warn">{item.competitor}</Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Likely displacement opportunity ·{' '}
                  <a
                    href={item.usesSource}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-[var(--text-primary)]"
                  >
                    Verified usage source
                  </a>
                </p>
                <div className="flex flex-wrap gap-2">
                  {item.signals.map((sig) => (
                    <a
                      key={`${item.companyId}-${sig.type}-${sig.title}`}
                      href={sig.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs underline text-[var(--text-primary)]"
                    >
                      {sig.title}
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </div>
  );
}
