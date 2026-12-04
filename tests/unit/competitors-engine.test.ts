import { describe, expect, it } from 'vitest';
import { extractedCompetitorSchema } from '@/lib/competitors';
import { verifyCitation } from '@/lib/discovery';

describe('P8/8a competitors schema & verification (COM-02, COM-03)', () => {
  it('validates direct, indirect, and alternative competitor kinds and rejects invalid ones', () => {
    for (const kind of ['direct', 'indirect', 'alternative'] as const) {
      const okRes = extractedCompetitorSchema.safeParse({
        name: 'PulseOps Inc',
        domain: 'pulseops.example',
        kind,
        summary: 'Automated revenue intelligence platform for RevOps teams.',
      });
      expect(okRes.success).toBe(true);
    }

    const badKind = extractedCompetitorSchema.safeParse({
      name: 'PulseOps Inc',
      domain: 'pulseops.example',
      kind: 'unknown',
      summary: 'Automated revenue intelligence platform.',
    });
    expect(badKind.success).toBe(false);

    const badDomain = extractedCompetitorSchema.safeParse({
      name: 'PulseOps Inc',
      domain: 'not a domain',
      kind: 'direct',
      summary: 'Automated revenue intelligence platform.',
    });
    expect(badDomain.success).toBe(false);
  });

  it('verifies valid claim and pricing quotes and rejects fabricated ones', () => {
    const sourceText =
      'PulseOps Inc offers automated pipeline forecasting. PulseOps pricing starts at $1,200 per month for Growth teams.';
    const url = 'https://pulseops.example/pricing';
    const fetchedAt = '2026-12-04T00:00:00.000Z';

    const validClaim = verifyCitation({
      quote: 'PulseOps Inc offers automated pipeline forecasting.',
      sourceText,
      url,
      fetchedAt,
    });
    expect(validClaim.verified).toBe(true);

    const fakeClaim = verifyCitation({
      quote: 'PulseOps Inc has 50,000 enterprise customers worldwide.',
      sourceText,
      url,
      fetchedAt,
    });
    expect(fakeClaim.verified).toBe(false);

    const validPrice = verifyCitation({
      quote: 'PulseOps pricing starts at $1,200 per month for Growth teams.',
      sourceText,
      url,
      fetchedAt,
    });
    expect(validPrice.verified).toBe(true);

    const fakePrice = verifyCitation({
      quote: 'PulseOps pricing starts at $499/mo for all teams.',
      sourceText,
      url,
      fetchedAt,
    });
    expect(fakePrice.verified).toBe(false);
  });
});
