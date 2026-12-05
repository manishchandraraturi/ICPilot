import { and, desc, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { competitorClaims, competitorPricing, competitors } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { ok, type Result } from '@/lib/result';
import type { VerifiedComparisonPoint } from './differentiation';
import type { CompetitorKind } from './types';

export interface CompetitorDetailItem {
  id: string;
  productId: string;
  name: string;
  domain: string | null;
  category: CompetitorKind;
  positioning: string | null;
  valueProps: VerifiedComparisonPoint[];
  advantagesVsUs: VerifiedComparisonPoint[];
  differentiatorsOurs: VerifiedComparisonPoint[];
  isDemo: boolean;
  claims: Array<{
    id: string;
    category: string;
    claim: string;
    url: string;
    quote: string;
    verified: boolean;
  }>;
  pricing: {
    isPublic: boolean;
    tierName: string | null;
    priceText: string;
    packaging: string | null;
  };
}

export interface CompetitorLandscapeSummary {
  totalCompetitors: number;
  byCategory: {
    direct: number;
    indirect: number;
    alternative: number;
  };
  publicPricingCount: number;
  nonPublicPricingCount: number;
  topDifferentiators: Array<{
    competitorName: string;
    category: string;
    point: string;
    url: string;
  }>;
}

export function buildCompetitorLandscapeSummary(
  items: CompetitorDetailItem[],
): CompetitorLandscapeSummary {
  const byCategory = { direct: 0, indirect: 0, alternative: 0 };
  let publicPricingCount = 0;
  let nonPublicPricingCount = 0;
  const topDifferentiators: CompetitorLandscapeSummary['topDifferentiators'] = [];

  for (const item of items) {
    byCategory[item.category] += 1;
    if (item.pricing.isPublic) {
      publicPricingCount += 1;
    } else {
      nonPublicPricingCount += 1;
    }
    for (const diff of item.differentiatorsOurs) {
      if (topDifferentiators.length < 12) {
        topDifferentiators.push({
          competitorName: item.name,
          category: diff.category,
          point: diff.point,
          url: diff.url,
        });
      }
    }
  }

  return {
    totalCompetitors: items.length,
    byCategory,
    publicPricingCount,
    nonPublicPricingCount,
    topDifferentiators,
  };
}

function asPoints(raw: unknown): VerifiedComparisonPoint[] {
  return Array.isArray(raw) ? (raw as VerifiedComparisonPoint[]) : [];
}

/**
 * Queries org-scoped competitors hydrated with verified claims, pricing
 * (defaulting to 'Pricing not public'), and landscape summary (COM-01..COM-04).
 */
export async function listCompetitorsForOrg(args: {
  orgId: string;
  includeDemo?: boolean;
  category?: CompetitorKind;
}): Promise<
  Result<{ competitors: CompetitorDetailItem[]; summary: CompetitorLandscapeSummary }, AppError>
> {
  const db = getDb();
  const conditions = [eq(competitors.orgId, args.orgId)];
  if (!args.includeDemo) conditions.push(eq(competitors.isDemo, false));
  if (args.category) conditions.push(eq(competitors.category, args.category));

  const compRows = await db
    .select()
    .from(competitors)
    .where(and(...conditions))
    .orderBy(desc(competitors.createdAt));

  if (compRows.length === 0) {
    return ok({ competitors: [], summary: buildCompetitorLandscapeSummary([]) });
  }

  const compIds = compRows.map((c) => c.id);
  const [claimRows, pricingRows] = await Promise.all([
    db
      .select()
      .from(competitorClaims)
      .where(and(inArray(competitorClaims.competitorId, compIds), eq(competitorClaims.verified, true))),
    db
      .select()
      .from(competitorPricing)
      .where(inArray(competitorPricing.competitorId, compIds)),
  ]);

  const claimsByComp = new Map<string, CompetitorDetailItem['claims']>();
  for (const c of claimRows) {
    const list = claimsByComp.get(c.competitorId) ?? [];
    list.push({
      id: c.id,
      category: 'positioning',
      claim: c.claim,
      url: '',
      quote: c.quote,
      verified: c.verified,
    });
    claimsByComp.set(c.competitorId, list);
  }

  const pricingByComp = new Map<string, typeof pricingRows[number]>();
  for (const p of pricingRows) {
    pricingByComp.set(p.competitorId, p);
  }

  const items: CompetitorDetailItem[] = compRows.map((c) => {
    const p = pricingByComp.get(c.id);
    const isPublic = Boolean(p?.isPublic);
    const cat: CompetitorKind =
      c.category === 'indirect' || c.category === 'alternative' ? c.category : 'direct';
    return {
      id: c.id,
      productId: c.productId,
      name: c.name,
      domain: c.domain,
      category: cat,
      positioning: c.positioning,
      valueProps: asPoints(c.valueProps),
      advantagesVsUs: asPoints(c.advantagesVsUs),
      differentiatorsOurs: asPoints(c.differentiatorsOurs),
      isDemo: c.isDemo,
      claims: claimsByComp.get(c.id) ?? [],
      pricing: {
        isPublic,
        tierName: p?.tierName ?? null,
        priceText: isPublic && p?.priceText ? p.priceText : 'Pricing not public',
        packaging: isPublic ? (p?.packaging ?? null) : null,
      },
    };
  });

  return ok({
    competitors: items,
    summary: buildCompetitorLandscapeSummary(items),
  });
}
