import type { IcpFields } from '@/lib/icp/schema';

export interface PersonaMatchResult {
  matched: boolean;
  matchedRoleLabel: string | null;
  score: number;
}

const TITLE_SYNONYMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bvp\b/g, 'vice president'],
  [/\bcfo\b/g, 'chief financial officer'],
  [/\bcto\b/g, 'chief technology officer'],
  [/\bceo\b/g, 'chief executive officer'],
  [/\bcro\b/g, 'chief revenue officer'],
  [/\bcoo\b/g, 'chief operating officer'],
];

const STOP_WORDS = new Set(['of', 'the', 'and', 'for', 'in', 'at', 'to']);

function expandTitleTokens(raw: string): Set<string> {
  let text = raw.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  for (const [pattern, replacement] of TITLE_SYNONYMS) {
    text = text.replace(pattern, replacement);
  }
  const tokens = text
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

function tokenOverlapScore(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Computes cosine similarity between two numeric vectors.
 * Returns 0 on empty, mismatched, or zero-norm vectors (never NaN).
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0 || !Number.isFinite(denom)) return 0;
  return dot / denom;
}

/**
 * Matches a candidate buyer's title and seniority against approved ICP personas (DIS-04).
 */
export function matchPersonToIcpPersonas(
  person: { title: string; seniority: string | null },
  personas: IcpFields['personas'],
  embeddings?: {
    titleVec: readonly number[];
    personaVecs: ReadonlyArray<{ roleLabel: string; vec: readonly number[] }>;
  },
): PersonaMatchResult {
  if (personas.length === 0) {
    return { matched: true, matchedRoleLabel: null, score: 1 };
  }

  const personTokens = expandTitleTokens(person.title);
  let bestScore = 0;
  let bestRole: string | null = null;

  for (const item of personas) {
    const persona = item.value;
    let titleBest = tokenOverlapScore(personTokens, expandTitleTokens(persona.role_label));
    for (const candidateTitle of persona.titles) {
      const score = tokenOverlapScore(personTokens, expandTitleTokens(candidateTitle));
      if (score > titleBest) titleBest = score;
    }

    const seniorityBonus =
      person.seniority && person.seniority.toLowerCase() === persona.seniority ? 0.15 : 0;

    let combined = Math.min(1, titleBest + seniorityBonus);
    if (embeddings) {
      const matchVec = embeddings.personaVecs.find((p) => p.roleLabel === persona.role_label);
      if (matchVec) {
        const sim = Math.max(0, cosineSimilarity(embeddings.titleVec, matchVec.vec));
        combined = Math.min(1, combined * 0.6 + sim * 0.4);
      }
    }

    if (combined > bestScore) {
      bestScore = combined;
      bestRole = persona.role_label;
    }
  }

  const rounded = Number(bestScore.toFixed(2));
  return {
    matched: rounded >= 0.45,
    matchedRoleLabel: rounded >= 0.45 ? bestRole : null,
    score: rounded,
  };
}
