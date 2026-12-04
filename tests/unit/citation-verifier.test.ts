import { describe, expect, it } from 'vitest';
import {
  discoveryCandidateSchema,
  verifyCandidateCitations,
  verifyCitation,
  type SourceLookupEntry,
} from '@/lib/discovery';

describe('P7/7b pure-code CitationVerifier', () => {
  it('verifies exact normalized match across casing, newlines, and punctuation', () => {
    const res = verifyCitation({
      quote: 'Acme Cloud Corp launched a new treasury platform.',
      sourceText: 'Press release:\n  ACME CLOUD CORP—launched a NEW treasury platform! Today.',
      url: 'https://acme.example/news',
      fetchedAt: '2026-12-04T00:00:00.000Z',
    });
    expect(res.verified).toBe(true);
    expect(res.verificationMethod).toBe('exact_normalized');
    expect(res.similarity).toBe(1);
  });

  it('verifies fuzzy >= 0.90 sliding-window match with minor OCR/punctuation drift', () => {
    const res = verifyCitation({
      quote:
        'Acme Cloud Corp expanded its treasury liquidity platform across European enterprise banking teams and doubled annual recurring revenue last quarter',
      sourceText:
        'Acme Cloud Corp expanded its automated treasury-liquidity platform across European enterprise banking teams and doubled annual recurring revenue last quarter.',
      url: 'https://acme.example/news',
      fetchedAt: '2026-12-04T00:00:00.000Z',
    });
    expect(res.verified).toBe(true);
    expect(res.verificationMethod).toBe('fuzzy_token_set_0.90');
    expect(res.similarity).toBeGreaterThanOrEqual(0.9);
  });

  it('rejects planted hallucinated quote', () => {
    const res = verifyCitation({
      quote: 'Acme Cloud Corp raised $500M from Mars Ventures yesterday.',
      sourceText: 'Acme Cloud Corp launched a new treasury platform for B2B CFOs.',
      url: 'https://acme.example/news',
      fetchedAt: '2026-12-04T00:00:00.000Z',
    });
    expect(res.verified).toBe(false);
    expect(res.verificationMethod).toBe('rejected_not_found');
  });

  it('rejects quotes shorter than 8 chars or longer than 400 chars', () => {
    const shortRes = verifyCitation({
      quote: 'Too sm',
      sourceText: 'Too sm',
      url: 'https://acme.example/news',
      fetchedAt: '2026-12-04T00:00:00.000Z',
    });
    expect(shortRes.verified).toBe(false);
    expect(shortRes.verificationMethod).toBe('rejected_length');

    const longRes = verifyCitation({
      quote: 'a'.repeat(405),
      sourceText: 'a'.repeat(500),
      url: 'https://acme.example/news',
      fetchedAt: '2026-12-04T00:00:00.000Z',
    });
    expect(longRes.verified).toBe(false);
    expect(longRes.verificationMethod).toBe('rejected_length');
  });

  it('rejects candidate when verified quote does not mention company name', () => {
    const sources = new Map<string, SourceLookupEntry>([
      [
        'https://acme.example/report',
        {
          id: 'src-1',
          url: 'https://acme.example/report',
          text: 'Enterprise cloud adoption grew 42% last year across EMEA.',
          fetchedAt: '2026-12-04T00:00:00.000Z',
        },
      ],
    ]);

    const candidate = discoveryCandidateSchema.parse({
      company: 'Vanguard Treasury Systems',
      domain: 'vanguard.example',
      company_quote: 'Enterprise cloud adoption grew 42% last year across EMEA.',
      company_source_url: 'https://acme.example/report',
    });

    const outcome = verifyCandidateCitations({ candidate, sourcesByUrl: sources });
    expect(outcome.accepted).toBe(false);
  });

  it('grounds person title (positive) and drops ungrounded person while keeping company (negative)', () => {
    const sourceText =
      'Acme Cloud Inc appointed Priya Nair as VP of Engineering to lead platform scaling. Priya Nair spoke at the annual user conference.';
    const sources = new Map<string, SourceLookupEntry>([
      [
        'https://acme.example/news',
        {
          id: 'src-1',
          url: 'https://acme.example/news',
          text: sourceText,
          fetchedAt: '2026-12-04T00:00:00.000Z',
        },
      ],
    ]);

    const goodCandidate = discoveryCandidateSchema.parse({
      company: 'Acme Cloud Inc',
      domain: 'acme.example',
      company_quote: 'Acme Cloud Inc appointed Priya Nair as VP of Engineering to lead platform scaling.',
      company_source_url: 'https://acme.example/news',
      person: {
        full_name: 'Priya Nair',
        title: 'VP of Engineering',
        seniority: 'vp',
        person_quote: 'Acme Cloud Inc appointed Priya Nair as VP of Engineering to lead platform scaling.',
        person_source_url: 'https://acme.example/news',
      },
    });

    const okOutcome = verifyCandidateCitations({ candidate: goodCandidate, sourcesByUrl: sources });
    expect(okOutcome.accepted).toBe(true);
    if (okOutcome.accepted) {
      expect(okOutcome.candidate.person?.title).toBe('VP of Engineering');
      expect(okOutcome.citations).toHaveLength(2);
    }

    const badPersonCandidate = discoveryCandidateSchema.parse({
      company: 'Acme Cloud Inc',
      domain: 'acme.example',
      company_quote: 'Acme Cloud Inc appointed Priya Nair as VP of Engineering to lead platform scaling.',
      company_source_url: 'https://acme.example/news',
      person: {
        full_name: 'Priya Nair',
        title: 'VP of Engineering',
        seniority: 'vp',
        person_quote: 'Priya Nair spoke at the annual user conference.',
        person_source_url: 'https://acme.example/news',
      },
    });

    const partialOutcome = verifyCandidateCitations({
      candidate: badPersonCandidate,
      sourcesByUrl: sources,
    });
    expect(partialOutcome.accepted).toBe(true);
    if (partialOutcome.accepted) {
      expect(partialOutcome.candidate.person).toBeNull();
      expect(partialOutcome.droppedPersonReason).toBeDefined();
    }
  });
});
