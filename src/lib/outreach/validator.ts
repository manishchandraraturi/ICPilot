import { PERSONA_RULES } from './persona-rules';
import type { CopyValidationResult, OutreachChannel, PersonaTier } from './types';

const FORBIDDEN_PHRASES = [
  'guaranteed',
  'act now',
  '100% free',
  'buy now',
  'risk-free',
  'limited time offer',
];

export function validateOutreachCopy(args: {
  body: string;
  subject?: string | null;
  personaTier: PersonaTier;
  channel: OutreachChannel;
}): CopyValidationResult {
  const rule = PERSONA_RULES[args.personaTier];
  const words = args.body.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const reasons: string[] = [];

  if (wordCount === 0) {
    reasons.push('Body is empty');
  }
  if (wordCount > rule.maxWords) {
    reasons.push(`Word count ${wordCount} exceeds ${rule.maxWords} for ${args.personaTier}`);
  }
  if (args.channel === 'email' && (!args.subject || args.subject.trim().length < 3)) {
    reasons.push('Email requires a subject');
  }

  const lower = args.body.toLowerCase();
  for (const phrase of FORBIDDEN_PHRASES) {
    if (lower.includes(phrase)) {
      reasons.push(`Contains forbidden phrase: "${phrase}"`);
    }
  }

  return {
    valid: reasons.length === 0,
    wordCount,
    maxWords: rule.maxWords,
    reasons,
  };
}
