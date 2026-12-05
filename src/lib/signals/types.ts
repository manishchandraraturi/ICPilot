export const SIGNAL_TYPES = [
  'funding',
  'job_posting',
  'exec_hire',
  'tech_change',
  'churn_risk',
  'renewal_window',
  'competitor_negative',
  'pricing_change',
  'press_mention',
  'hiring_freeze',
] as const;

export type SignalType = (typeof SIGNAL_TYPES)[number];

export interface PersistedSignalRecord {
  id: string;
  orgId: string;
  companyId: string;
  type: SignalType;
  title: string;
  detail: string | null;
  sourceId: string;
  quote: string;
  strength: number;
  detectedAt: string;
}
