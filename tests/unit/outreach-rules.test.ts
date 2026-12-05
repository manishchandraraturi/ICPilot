import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEQUENCE_STEPS,
  buildVariantId,
  classifyPersonaTier,
  validateOutreachCopy,
} from '@/lib/outreach';

describe('P12/12a persona rules, 5-step sequence, and copy validator', () => {
  it('classifies persona tiers and builds 5-step sequence + variant IDs', () => {
    expect(classifyPersonaTier('Chief Revenue Officer')).toBe('c_suite');
    expect(classifyPersonaTier('VP of Engineering')).toBe('vp');
    expect(classifyPersonaTier('Director of RevOps')).toBe('director');
    expect(classifyPersonaTier('Account Executive')).toBe('ic_manager');

    expect(DEFAULT_SEQUENCE_STEPS).toHaveLength(5);
    expect(DEFAULT_SEQUENCE_STEPS.map((s) => s.channel)).toEqual([
      'email',
      'linkedin',
      'email',
      'linkedin',
      'email',
    ]);
    expect(buildVariantId(1, 'A')).toBe('step1-A');
    expect(buildVariantId(3, 'B')).toBe('step3-B');
  });

  it('validates clean copy and rejects over-length or spam-phrase copy', () => {
    const okRes = validateOutreachCopy({
      body: 'Noticed your team is hiring a VP of RevOps. Worth a quick 10-minute chat?',
      subject: 'RevOps hiring at Acme',
      personaTier: 'c_suite',
      channel: 'email',
    });
    expect(okRes.valid).toBe(true);

    const tooLong = Array.from({ length: 95 }, () => 'word').join(' ');
    const longRes = validateOutreachCopy({
      body: tooLong,
      subject: 'Test',
      personaTier: 'c_suite',
      channel: 'email',
    });
    expect(longRes.valid).toBe(false);

    const spamRes = validateOutreachCopy({
      body: 'Act now for a guaranteed 10x pipeline boost!',
      subject: 'Boost',
      personaTier: 'vp',
      channel: 'email',
    });
    expect(spamRes.valid).toBe(false);
  });
});
