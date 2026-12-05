export type OutreachChannel = 'email' | 'linkedin';

export type OutreachMessageStatus =
  | 'draft'
  | 'needs_review'
  | 'approved'
  | 'rejected'
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'bounced'
  | 'replied';

export interface PersonaMessagingRule {
  roleKey: string;
  label: string;
  tone: string;
  emailMaxWords: number;
  linkedinMaxWords: number;
  maxCtas: number;
  ctaStyle: string;
  bannedPhrases: string[];
}

export interface SequenceStepBlueprint {
  stepIndex: number;
  dayOffset: number;
  channel: OutreachChannel;
  templateId: string;
  label: string;
  goal: string;
}

export interface ValuePropositionOption {
  id: string;
  label: string;
  statement: string;
}
