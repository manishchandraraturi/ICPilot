import type { PersonaRule, PersonaTier, SequenceStepConfig } from './types';

export const PERSONA_RULES: Record<PersonaTier, PersonaRule> = {
  c_suite: {
    tier: 'c_suite',
    tone: 'executive-concise',
    maxWords: 90,
    ctaStyle: 'strategic-question',
  },
  vp: {
    tier: 'vp',
    tone: 'outcome-focused',
    maxWords: 120,
    ctaStyle: 'peer-benchmark',
  },
  director: {
    tier: 'director',
    tone: 'operational-metric',
    maxWords: 140,
    ctaStyle: 'workflow-demo',
  },
  ic_manager: {
    tier: 'ic_manager',
    tone: 'tactical-helpful',
    maxWords: 150,
    ctaStyle: 'resource-share',
  },
};

export const DEFAULT_SEQUENCE_STEPS: readonly SequenceStepConfig[] = [
  { stepNumber: 1, channel: 'email', delayDays: 0, purpose: 'Signal-led opener' },
  { stepNumber: 2, channel: 'linkedin', delayDays: 2, purpose: 'Warm connection note' },
  { stepNumber: 3, channel: 'email', delayDays: 5, purpose: 'Value & proof follow-up' },
  { stepNumber: 4, channel: 'linkedin', delayDays: 8, purpose: 'Short LinkedIn bump' },
  { stepNumber: 5, channel: 'email', delayDays: 12, purpose: 'Polite breakup' },
];

export function classifyPersonaTier(title?: string | null): PersonaTier {
  const t = (title ?? '').toLowerCase();
  if (/\b(ceo|cfo|cto|coo|cro|cmo|chief|founder|president)\b/.test(t)) return 'c_suite';
  if (/\b(vp|vice president|svp|evp)\b/.test(t)) return 'vp';
  if (/\b(director|head of)\b/.test(t)) return 'director';
  return 'ic_manager';
}

export function buildVariantId(stepNumber: number, variant: 'A' | 'B'): string {
  return `step${stepNumber}-${variant}`;
}
