import { DEFAULT_BANNED_PHRASES } from './templates';
import type { OutreachChannel, PersonaMessagingRule } from './types';

export type ValidationViolationCode =
  | 'WORD_LIMIT'
  | 'CTA_COUNT'
  | 'BANNED_PHRASE'
  | 'MISSING_SIGNAL'
  | 'UNVERIFIED_NUMBER';

export interface OutreachValidationViolation {
  code: ValidationViolationCode;
  message: string;
}

export interface OutreachValidationResult {
  valid: boolean;
  violations: OutreachValidationViolation[];
  stats: {
    wordCount: number;
    ctaCount: number;
    matchedSignalIds: string[];
  };
}

const STOPWORDS = new Set([
  'that',
  'this',
  'with',
  'from',
  'your',
  'their',
  'about',
  'ahead',
  'have',
  'will',
  'they',
]);

const CTA_PHRASES = [
  'book a',
  'schedule a',
  'hop on a',
  'grab 15',
  'worth a quick',
  'open to a',
  'reply with',
  'let me know if',
];

function countCtas(body: string): number {
  const questionMarks = (body.match(/\?/g) ?? []).length;
  const lower = body.toLowerCase();
  let phraseHits = 0;
  for (const phrase of CTA_PHRASES) {
    if (lower.includes(phrase)) phraseHits += 1;
  }
  return questionMarks > 0 ? questionMarks : phraseHits;
}

export function validateOutreachDraft(args: {
  draft: {
    channel: OutreachChannel;
    subject?: string | null;
    body: string;
    signalIds: readonly string[];
  };
  personaRule: PersonaMessagingRule;
  availableSignals: ReadonlyArray<{
    id: string;
    title: string;
    quote: string;
    detail?: string | null;
  }>;
  allowedFactTexts?: ReadonlyArray<string>;
}): OutreachValidationResult {
  const violations: OutreachValidationViolation[] = [];
  const maxWords =
    args.draft.channel === 'linkedin'
      ? args.personaRule.linkedinMaxWords
      : args.personaRule.emailMaxWords;

  const wordCount = args.draft.body.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount < 8 || wordCount > maxWords) {
    violations.push({
      code: 'WORD_LIMIT',
      message: `Word count ${wordCount} must be between 8 and ${maxWords}`,
    });
  }

  const ctaCount = countCtas(args.draft.body);
  if (ctaCount !== args.personaRule.maxCtas) {
    violations.push({
      code: 'CTA_COUNT',
      message: `Expected ${args.personaRule.maxCtas} CTA(s), found ${ctaCount}`,
    });
  }

  const combinedCopy = `${args.draft.subject ?? ''} ${args.draft.body}`.toLowerCase();
  const banned = [...DEFAULT_BANNED_PHRASES, ...args.personaRule.bannedPhrases];
  for (const phrase of banned) {
    if (combinedCopy.includes(phrase.toLowerCase())) {
      violations.push({
        code: 'BANNED_PHRASE',
        message: `Contains banned phrase: "${phrase}"`,
      });
    }
  }

  const signalMap = new Map(args.availableSignals.map((s) => [s.id, s]));
  const matchedSignalIds: string[] = [];
  const bodyLower = args.draft.body.toLowerCase();

  for (const sid of args.draft.signalIds) {
    const sig = signalMap.get(sid);
    if (!sig) continue;
    const tokens = `${sig.title} ${sig.quote}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4 && !STOPWORDS.has(t));
    const hits = tokens.filter((t) => bodyLower.includes(t));
    if (hits.length >= 2) {
      matchedSignalIds.push(sid);
    }
  }

  if (args.draft.signalIds.length === 0 || matchedSignalIds.length === 0) {
    violations.push({
      code: 'MISSING_SIGNAL',
      message: 'Draft must cite and reference at least one verified signal',
    });
  }

  const corpus = [
    ...args.availableSignals.map((s) => `${s.title} ${s.quote} ${s.detail ?? ''}`),
    ...(args.allowedFactTexts ?? []),
  ]
    .join(' ')
    .toLowerCase();

  const numericTokens =
    combinedCopy.match(/\b\d+(?:\.\d+)?%|\$\d+(?:[.,]\d+)?[kmb]?|\b\d+(?:\.\d+)?x\b/gi) ?? [];
  for (const num of numericTokens) {
    if (!corpus.includes(num.toLowerCase())) {
      violations.push({
        code: 'UNVERIFIED_NUMBER',
        message: `Numeric claim "${num}" not found in verified signals or facts`,
      });
    }
  }

  return {
    valid: violations.length === 0,
    violations,
    stats: {
      wordCount,
      ctaCount,
      matchedSignalIds,
    },
  };
}
