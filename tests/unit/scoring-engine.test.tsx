import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ScoringWeightsCard } from '@/components/features/settings/scoring-weights-card';
import { ScoreBreakdownPopover } from '@/components/features/signals/score-breakdown-popover';
import {
  computeCompositeScore,
  computeFitScore,
  computeIntentScore,
  computeTier,
} from '@/lib/scoring';

describe('P10/10d Fit & Intent scoring engine & UI', () => {
  it('computes all 6 Fit components (sum = 100) and zero-match 0', () => {
    const full = computeFitScore({
      industryMatch: true,
      sizeMatch: true,
      personaScore: 1,
      geographyMatch: true,
      techStackMatch: true,
      referenceSimilarityScore: 1,
    });
    expect(full.score).toBe(100);
    expect(full.components).toEqual({
      industry: 25,
      size: 20,
      persona: 20,
      geography: 10,
      techStack: 10,
      referenceSimilarity: 15,
    });

    const empty = computeFitScore({
      industryMatch: false,
      sizeMatch: false,
      personaScore: 0,
      geographyMatch: false,
      techStackMatch: false,
      referenceSimilarityScore: 0,
    });
    expect(empty.score).toBe(0);
  });

  it('computes Intent points, 30d half-life decay, max-2 job postings, and 100 cap', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);

    const decayed = computeIntentScore(
      [{ type: 'funding', title: 'Series B', detectedAt: thirtyDaysAgo }],
      now,
    );
    expect(decayed.score).toBe(15); // 30 * 0.5 = 15

    const jobsOnly = computeIntentScore(
      [
        { type: 'job_posting', title: 'VP Sales', detectedAt: now },
        { type: 'job_posting', title: 'VP Eng', detectedAt: now },
        { type: 'job_posting', title: 'VP Ops', detectedAt: now },
      ],
      now,
    );
    expect(jobsOnly.score).toBe(50); // max 2 job postings * 25 = 50

    const capped = computeIntentScore(
      [
        { type: 'funding', title: 'Series B', detectedAt: now },
        { type: 'job_posting', title: 'VP Sales', detectedAt: now },
        { type: 'job_posting', title: 'VP Eng', detectedAt: now },
        { type: 'renewal_window', title: 'Q4 renewal', detectedAt: now },
      ],
      now,
    );
    expect(capped.score).toBe(100);
  });

  it('enforces exact tier boundaries 74/75 (B/A) and 49/50 (C/B)', () => {
    expect(computeTier(75)).toBe('A');
    expect(computeTier(74)).toBe('B');
    expect(computeTier(50)).toBe('B');
    expect(computeTier(49)).toBe('C');
    expect(computeCompositeScore(100, 100)).toEqual({ compositeScore: 100, tier: 'A' });
  });

  it('renders ScoreBreakdownPopover and ScoringWeightsCard', () => {
    const popHtml = renderToStaticMarkup(
      <ScoreBreakdownPopover compositeScore={82} tier="A" />,
    );
    expect(popHtml).toContain('82');
    expect(popHtml).toContain('Tier A');

    const weightsHtml = renderToStaticMarkup(<ScoringWeightsCard />);
    expect(weightsHtml).toContain('Fit &amp; Intent Scoring Weights');
    expect(weightsHtml).toContain('60% Fit / 40% Intent');
  });
});
