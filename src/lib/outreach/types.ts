export type PersonaTier = 'c_suite' | 'vp' | 'director' | 'ic_manager';

export type OutreachChannel = 'email' | 'linkedin';

export interface PersonaRule {
  tier: PersonaTier;
  tone: string;
  maxWords: number;
  ctaStyle: string;
}

export interface SequenceStepConfig {
  stepNumber: number;
  channel: OutreachChannel;
  delayDays: number;
  purpose: string;
}

export interface CopyValidationResult {
  valid: boolean;
  wordCount: number;
  maxWords: number;
  reasons: string[];
}
