import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ScoreBadge, ScoringWeightsCard } from '@/components/features/scoring';
import { computeLeadScore, tierFromCompositeScore } from '@/lib/scoring';

describe('P10/10d Fit & Intent scoring engine & UI', () => {
  it('enforces exact tier boundaries 74/75 (B/A) and 49/50 (C/B)', () => {
    expect(tierFromCompositeScore(75)).toBe('A');
    expect(tierFromCompositeScore(74)).toBe('B');
    expect(tierFromCompositeScore(50)).toBe('B');
    expect(tierFromCompositeScore(49)).toBe('C');
  });

  it('computes fitScore, intentScore with recency decay, and compositeScore', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    const res = computeLeadScore({
      now,
      fit: { industryMatch: true, sizeMatch: true, geoMatch: true, techMatch: true },
      signals: [
        { type: 'funding', strength: 1.0, detectedAt: now },
        { type: 'job_posting', strength: 0.9, detectedAt: now },
      ],
    });

    expect(res.fitScore).toBe(100);
    expect(res.intentScore).toBeGreaterThan(50);
    expect(res.compositeScore).toBeGreaterThanOrEqual(75);
    expect(res.tier).toBe('A');
  });

  it('renders ScoreBadge and ScoringWeightsCard', () => {
    const badgeHtml = renderToStaticMarkup(
      <ScoreBadge compositeScore={82} tier="A" fitScore={90} intentScore={72} />,
    );
    expect(badgeHtml).toContain('82');
    expect(badgeHtml).toContain('Tier A');

    const weightsHtml = renderToStaticMarkup(<ScoringWeightsCard />);
    expect(weightsHtml).toContain('Fit &amp; Intent Scoring Weights');
    expect(weightsHtml).toContain('Fit Weight: 55%');
    expect(weightsHtml).toContain('Intent Weight: 45%');
  });
});
