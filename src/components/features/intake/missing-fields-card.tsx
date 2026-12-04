'use client';

import { useRouter } from 'next/navigation';
import { Badge, NavyPill, Surface } from '@/components/glass';
import {
  ICP_GENERATION_MIN_COMPLETENESS,
  INTAKE_REQUIRED_FIELDS,
} from '@/lib/intake/schema';

export interface MissingFieldsCardProps {
  completeness: number;
  missingFields: string[];
  onGenerateIcp?: () => void;
}

const FIELD_LABELS: Record<string, string> = {
  product_name: 'Product name',
  one_liner: 'One-liner',
  features: 'Core features',
  capabilities: 'Capabilities',
  constraints: 'Technical constraints',
  reference_customers: 'Reference customers',
  'pricing.model': 'Pricing model',
  'pricing.acv_range': 'ACV range',
};

export function MissingFieldsCard({
  completeness,
  missingFields,
  onGenerateIcp,
}: MissingFieldsCardProps) {
  const router = useRouter();
  const pct = Math.round(completeness * 100);
  const canGenerate = completeness >= ICP_GENERATION_MIN_COMPLETENESS;
  const missingSet = new Set(missingFields);

  const handleGenerate = () => {
    if (!canGenerate) return;
    if (onGenerateIcp) {
      onGenerateIcp();
    } else {
      router.push('/icp');
    }
  };

  return (
    <Surface variant="card" className="p-[var(--s-5)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="type-card-title">Intake Completeness</h2>
          <p className="mt-1 type-sublabel">
            Unknown fields stay blank until provided.
          </p>
        </div>
        <span className="tnum text-[24px] font-light text-[var(--ink-900)]">{pct}%</span>
      </div>

      <div className="mt-[var(--s-3)] h-2 w-full overflow-hidden rounded-full bg-[var(--glass-divider)]">
        <div
          className="h-full rounded-full bg-[var(--ink-900)] transition-all"
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>

      <div className="mt-[var(--s-4)] grid grid-cols-2 gap-2">
        {INTAKE_REQUIRED_FIELDS.map((field) => {
          const isMissing = missingSet.has(field);
          return (
            <div
              key={field}
              className="glass-tile flex items-center justify-between gap-2 px-[var(--s-3)] py-1.5"
            >
              <span className="text-[12px] text-[var(--ink-900)]">
                {FIELD_LABELS[field] ?? field}
              </span>
              <Badge tone={isMissing ? 'warn' : 'ok'}>
                {isMissing ? 'missing' : 'complete'}
              </Badge>
            </div>
          );
        })}
      </div>

      <div className="mt-[var(--s-4)] flex flex-col gap-2">
        <NavyPill type="button" disabled={!canGenerate} onClick={handleGenerate}>
          Generate ICP
        </NavyPill>
        {!canGenerate ? (
          <p className="type-sublabel text-[var(--warn)]">
            Complete at least 70% of intake fields to generate an ICP
          </p>
        ) : null}
      </div>
    </Surface>
  );
}
