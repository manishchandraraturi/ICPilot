import type {
  OutreachChannel,
  PersonaMessagingRule,
  SequenceStepBlueprint,
  ValuePropositionOption,
} from './types';

export const DEFAULT_SEQUENCE_BLUEPRINT: ReadonlyArray<SequenceStepBlueprint> = [
  {
    stepIndex: 1,
    dayOffset: 0,
    channel: 'email',
    templateId: 'sig_intro_v1',
    label: 'Email #1 · Signal Intro',
    goal: 'Reference verified trigger signal and ask one low-friction diagnostic question',
  },
  {
    stepIndex: 2,
    dayOffset: 2,
    channel: 'linkedin',
    templateId: 'li_connect_v1',
    label: 'LinkedIn #1 · Connect Note',
    goal: 'Concise connection request referencing shared context or signal',
  },
  {
    stepIndex: 3,
    dayOffset: 5,
    channel: 'email',
    templateId: 'vp_followup_v1',
    label: 'Email #2 · Value Prop Follow-Up',
    goal: 'Connect trigger signal to concrete product value proposition',
  },
  {
    stepIndex: 4,
    dayOffset: 8,
    channel: 'linkedin',
    templateId: 'li_nudge_v1',
    label: 'LinkedIn #2 · Context Message',
    goal: 'Short follow-up note reinforcing buyer pain point',
  },
  {
    stepIndex: 5,
    dayOffset: 12,
    channel: 'email',
    templateId: 'breakup_v1',
    label: 'Email #3 · Polite Breakup',
    goal: 'Brief close-the-loop note with single opt-in CTA',
  },
];

export const DEFAULT_BANNED_PHRASES: ReadonlyArray<string> = [
  'just checking in',
  'touching base',
  'bumping this',
  'synergy',
  'guaranteed roi',
  '10x your',
  'act now',
  'limited time offer',
];

export const PERSONA_MESSAGING_RULES: ReadonlyArray<PersonaMessagingRule> = [
  {
    roleKey: 'c_level',
    label: 'C-Level Executive',
    tone: 'executive, direct, zero fluff',
    emailMaxWords: 110,
    linkedinMaxWords: 45,
    maxCtas: 1,
    ctaStyle: 'strategic-question',
    bannedPhrases: [],
  },
  {
    roleKey: 'vp_director',
    label: 'VP / Director',
    tone: 'peer-to-peer, outcome-oriented, concise',
    emailMaxWords: 135,
    linkedinMaxWords: 55,
    maxCtas: 1,
    ctaStyle: 'peer-benchmark',
    bannedPhrases: [],
  },
  {
    roleKey: 'technical',
    label: 'Technical / Engineering',
    tone: 'architectural, concrete, evidence-first',
    emailMaxWords: 150,
    linkedinMaxWords: 60,
    maxCtas: 1,
    ctaStyle: 'technical-walkthrough',
    bannedPhrases: [],
  },
  {
    roleKey: 'default',
    label: 'General Buyer',
    tone: 'consultative, clear, respectful',
    emailMaxWords: 130,
    linkedinMaxWords: 55,
    maxCtas: 1,
    ctaStyle: 'diagnostic-question',
    bannedPhrases: [],
  },
];

export function resolvePersonaRule(
  personTitle?: string | null,
  seniority?: string | null,
): PersonaMessagingRule {
  const hay = `${personTitle ?? ''} ${seniority ?? ''}`.toLowerCase();
  if (/\b(ceo|cfo|cto|coo|cro|cmo|chief|founder|president|c_level)\b/.test(hay)) {
    return PERSONA_MESSAGING_RULES[0]!;
  }
  if (/\b(vp|vice president|svp|evp|director|head of)\b/.test(hay)) {
    return PERSONA_MESSAGING_RULES[1]!;
  }
  if (/\b(engineer|architect|developer|devops|security|data)\b/.test(hay)) {
    return PERSONA_MESSAGING_RULES[2]!;
  }
  return PERSONA_MESSAGING_RULES[3]!;
}

function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function extractValuePropositions(intake: {
  one_liner?: string | null;
  features?: string[];
  capabilities?: string[];
}): ValuePropositionOption[] {
  const options: ValuePropositionOption[] = [];

  if (intake.one_liner?.trim()) {
    options.push({
      id: `vp_${sanitizeSlug(intake.one_liner.slice(0, 24)) || 'core'}`,
      label: 'Core Value Prop',
      statement: intake.one_liner.trim(),
    });
  }

  for (const feat of intake.features ?? []) {
    if (!feat.trim()) continue;
    options.push({
      id: `vp_${sanitizeSlug(feat.slice(0, 24))}`,
      label: feat.trim().slice(0, 40),
      statement: feat.trim(),
    });
  }

  for (const cap of intake.capabilities ?? []) {
    if (!cap.trim()) continue;
    options.push({
      id: `vp_${sanitizeSlug(cap.slice(0, 24))}`,
      label: cap.trim().slice(0, 40),
      statement: cap.trim(),
    });
  }

  if (options.length === 0) {
    options.push({
      id: 'vp_workflow_efficiency',
      label: 'Workflow Efficiency',
      statement: 'Streamline operational workflows with verifiable automation.',
    });
  }

  return options.slice(0, 6);
}

export function buildVariantId(args: {
  templateId: string;
  channel: OutreachChannel;
  valuePropId: string;
}): string {
  return `${sanitizeSlug(args.templateId)}:${args.channel}:${sanitizeSlug(args.valuePropId)}`;
}
