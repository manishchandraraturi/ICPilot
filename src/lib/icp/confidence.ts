export interface IcpEvidenceItem {
  kind: 'intake' | 'source';
  ref: string;
  quote: string;
}

export type SpecificityLevel = 'concrete' | 'broad' | 'vague';

function normalizeText(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function verifyEvidenceAgainstCorpus(
  evidence: IcpEvidenceItem[],
  corpusTexts: string[],
): IcpEvidenceItem[] {
  const normalizedCorpus = corpusTexts.map(normalizeText).filter(Boolean);
  return evidence.filter((item) => {
    const q = normalizeText(item.quote);
    if (q.length < 4) return false;
    return normalizedCorpus.some((text) => text.includes(q));
  });
}

export function computeIcpFieldConfidence(args: {
  evidence: IcpEvidenceItem[];
  corpusTexts: string[];
  specificity: SpecificityLevel;
  userConfirmed?: boolean;
}): number {
  const verified = verifyEvidenceAgainstCorpus(args.evidence, args.corpusTexts);
  const verifiedEvidenceCount = verified.length;
  const evidenceCoverage = Math.min(1, verifiedEvidenceCount / 3);
  const distinctSources = new Set(verified.map((e) => `${e.kind}:${e.ref}`)).size;
  const sourceAgreement =
    verifiedEvidenceCount === 0 ? 0 : Math.min(1, distinctSources / verifiedEvidenceCount);
  const specificity =
    args.specificity === 'concrete' ? 1 : args.specificity === 'broad' ? 0.5 : 0.2;
  const userConfirmed = args.userConfirmed ? 1 : 0;

  const raw =
    0.4 * evidenceCoverage +
    0.25 * sourceAgreement +
    0.2 * specificity +
    0.15 * userConfirmed;

  const capped = verifiedEvidenceCount === 0 ? Math.min(raw, 0.3) : raw;
  return Number(Math.min(1, Math.max(0, capped)).toFixed(2));
}
