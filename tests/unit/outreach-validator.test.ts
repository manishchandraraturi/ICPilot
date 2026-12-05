import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEQUENCE_BLUEPRINT,
  buildVariantId,
  extractValuePropositions,
  resolvePersonaRule,
  validateOutreachDraft,
} from '@/lib/outreach';

const SAMPLE_SIGNALS = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    title: 'Series B Funding',
    quote: 'Acme Cloud announced $28M Series B funding to scale warehouse automation.',
    detail: '$28M Series B',
  },
];

describe('P12/12a persona rules, 5-step sequence, variant_id, and copy validator', () => {
  it('defines 5-step multi-channel sequence and formats variant_id', () => {
    expect(DEFAULT_SEQUENCE_BLUEPRINT).toHaveLength(5);
    expect(DEFAULT_SEQUENCE_BLUEPRINT.map((s) => [s.dayOffset, s.channel])).toEqual([
      [0, 'email'],
      [2, 'linkedin'],
      [5, 'email'],
      [8, 'linkedin'],
      [12, 'email'],
    ]);
    expect(
      buildVariantId({
        templateId: 'sig_intro_v1',
        channel: 'email',
        valuePropId: 'vp_audit_trail',
      }),
    ).toBe('sig_intro_v1:email:vp_audit_trail');
  });

  it('resolves persona rules and extracts value propositions from intake', () => {
    const cLevel = resolvePersonaRule('Chief Financial Officer', 'c_level');
    const vp = resolvePersonaRule('VP Engineering', 'vp');
    expect(cLevel.emailMaxWords).toBe(110);
    expect(cLevel.linkedinMaxWords).toBe(45);
    expect(vp.emailMaxWords).toBe(135);

    const vps = extractValuePropositions({
      one_liner: 'Automated compliance audit trails',
      features: ['Real-time SOC2 evidence'],
    });
    expect(vps.length).toBeGreaterThanOrEqual(2);
  });

  it('validates a grounded signal-led draft with single CTA', () => {
    const rule = resolvePersonaRule('Chief Financial Officer', 'c_level');
    const res = validateOutreachDraft({
      draft: {
        channel: 'email',
        subject: 'Warehouse automation after $28M Series B',
        body: 'Congrats on the $28M Series B funding for warehouse automation at Acme Cloud. As you scale post-funding operations, teams often hit audit bottlenecks. Worth a quick 15-minute look at how we automate compliance?',
        signalIds: [SAMPLE_SIGNALS[0]!.id],
      },
      personaRule: rule,
      availableSignals: SAMPLE_SIGNALS,
    });

    expect(res.valid).toBe(true);
    expect(res.violations).toEqual([]);
  });

  it('rejects WORD_LIMIT, CTA_COUNT, BANNED_PHRASE, MISSING_SIGNAL, and UNVERIFIED_NUMBER', () => {
    const rule = resolvePersonaRule('Chief Financial Officer', 'c_level');

    const longBody = `${Array.from({ length: 125 }, () => 'word').join(' ')} warehouse automation funding?`;
    const wordFail = validateOutreachDraft({
      draft: { channel: 'email', subject: 'Hi', body: longBody, signalIds: [SAMPLE_SIGNALS[0]!.id] },
      personaRule: rule,
      availableSignals: SAMPLE_SIGNALS,
    });
    expect(wordFail.violations.some((v) => v.code === 'WORD_LIMIT')).toBe(true);

    const ctaFail = validateOutreachDraft({
      draft: {
        channel: 'email',
        subject: 'Hi',
        body: 'Saw your Series B funding for warehouse automation. Open to a chat? Or prefer next week?',
        signalIds: [SAMPLE_SIGNALS[0]!.id],
      },
      personaRule: rule,
      availableSignals: SAMPLE_SIGNALS,
    });
    expect(ctaFail.violations.some((v) => v.code === 'CTA_COUNT')).toBe(true);

    const bannedFail = validateOutreachDraft({
      draft: {
        channel: 'email',
        subject: 'Just checking in',
        body: 'Saw your Series B funding for warehouse automation. Worth a quick chat?',
        signalIds: [SAMPLE_SIGNALS[0]!.id],
      },
      personaRule: rule,
      availableSignals: SAMPLE_SIGNALS,
    });
    expect(bannedFail.violations.some((v) => v.code === 'BANNED_PHRASE')).toBe(true);

    const sigFail = validateOutreachDraft({
      draft: {
        channel: 'email',
        subject: 'Hello',
        body: 'Generic outreach message with no signal reference at all. Worth a quick chat?',
        signalIds: [],
      },
      personaRule: rule,
      availableSignals: SAMPLE_SIGNALS,
    });
    expect(sigFail.violations.some((v) => v.code === 'MISSING_SIGNAL')).toBe(true);

    const numFail = validateOutreachDraft({
      draft: {
        channel: 'email',
        subject: 'Cut costs',
        body: 'Saw your Series B funding for warehouse automation. We cut compliance costs by 73%. Worth a quick chat?',
        signalIds: [SAMPLE_SIGNALS[0]!.id],
      },
      personaRule: rule,
      availableSignals: SAMPLE_SIGNALS,
    });
    expect(numFail.violations.some((v) => v.code === 'UNVERIFIED_NUMBER')).toBe(true);
  });
});
