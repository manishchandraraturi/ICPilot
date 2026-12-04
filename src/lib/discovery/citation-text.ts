const CORP_SUFFIXES = new Set([
  'inc',
  'incorporated',
  'llc',
  'ltd',
  'limited',
  'corp',
  'corporation',
  'co',
  'company',
  'gmbh',
  'plc',
  'technologies',
  'software',
  'labs',
  'group',
]);

const TITLE_FILLERS = new Set(['of', 'the', 'and', 'for', 'at', 'in']);

const TITLE_ABBREVIATIONS: Record<string, string[]> = {
  vp: ['vice president'],
  svp: ['senior vice president'],
  evp: ['executive vice president'],
  cfo: ['chief financial officer'],
  cto: ['chief technology officer'],
  ceo: ['chief executive officer'],
  cro: ['chief revenue officer'],
  coo: ['chief operating officer'],
};

export function normaliseCitationText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenSetSimilarity(a: string, b: string): number {
  const tokensA = new Set(normaliseCitationText(a).split(' ').filter(Boolean));
  const tokensB = new Set(normaliseCitationText(b).split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function bestWindowTokenSimilarity(normQuote: string, normSource: string): number {
  if (!normQuote || !normSource) return 0;
  const windowLen = Math.max(normQuote.length, Math.ceil(normQuote.length * 1.15));
  if (normSource.length <= windowLen) {
    return tokenSetSimilarity(normQuote, normSource);
  }

  let best = 0;
  const stride = Math.max(1, Math.floor(normQuote.length * 0.05));
  for (let start = 0; start < normSource.length; start += stride) {
    const win = normSource.slice(start, start + windowLen);
    const sim = tokenSetSimilarity(normQuote, win);
    if (sim > best) best = sim;
    if (best >= 1) break;
    if (start + windowLen >= normSource.length) break;
  }
  return best;
}

export function quoteMentionsCompany(quote: string, companyName: string): boolean {
  const normQuote = normaliseCitationText(quote);
  const tokens = normaliseCitationText(companyName)
    .split(' ')
    .filter((t) => t.length >= 2 && !CORP_SUFFIXES.has(t));

  if (tokens.length === 0) return false;
  const matches = tokens.filter((t) => normQuote.includes(t)).length;
  if (tokens.length <= 2) return matches === tokens.length;
  return matches / tokens.length >= 0.75;
}

export function quoteMentionsTitle(quote: string, title: string): boolean {
  const normQuote = normaliseCitationText(quote);
  const tokens = normaliseCitationText(title)
    .split(' ')
    .filter((t) => t.length >= 2 && !TITLE_FILLERS.has(t));

  if (tokens.length === 0) return false;
  for (const t of tokens) {
    if (normQuote.includes(t)) return true;
    const expansions = TITLE_ABBREVIATIONS[t];
    if (expansions?.some((exp) => normQuote.includes(exp))) return true;
  }
  return false;
}
