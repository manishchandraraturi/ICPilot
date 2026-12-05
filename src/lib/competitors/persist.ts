import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { competitorClaims, competitorPricing, competitors } from '@/lib/db/schema';
import { verifyCitation } from '@/lib/discovery';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { syncCompetitorToGraph } from '@/lib/graph';
import { logger } from '@/lib/logger';
import { err, ok, type Result } from '@/lib/result';
import type {
  CompetitorSourceEntry,
  ExtractedCompetitor,
  PersistCompetitorResult,
} from './types';

interface VerifiedClaimRow {
  category: string;
  claim: string;
  sourceId: string;
  url: string;
  quote: string;
  verified: true;
}

interface NormalizedPricingRow {
  model: string | null;
  tiers: string[];
  priceNotes: string | null;
  isPublic: boolean;
  sourceId: string | null;
  url: string | null;
  quote: string | null;
  verified: boolean;
}

async function verifyClaims(args: {
  orgId: string;
  runId: string;
  candidate: ExtractedCompetitor;
  sourcesByUrl: ReadonlyMap<string, CompetitorSourceEntry>;
}): Promise<{ verifiedClaims: VerifiedClaimRow[]; rejectedClaimsCount: number }> {
  const verifiedClaims: VerifiedClaimRow[] = [];
  let rejectedClaimsCount = 0;

  for (const claim of args.candidate.claims) {
    const source = args.sourcesByUrl.get(claim.source_url);
    const check = source
      ? verifyCitation({
          quote: claim.quote,
          sourceText: source.text,
          url: source.url,
          fetchedAt: source.fetchedAt,
        })
      : null;

    if (check?.verified && source) {
      verifiedClaims.push({
        category: claim.category,
        claim: claim.claim,
        sourceId: source.id,
        url: source.url,
        quote: claim.quote,
        verified: true,
      });
    } else {
      rejectedClaimsCount += 1;
      await emitAgentEvent({
        orgId: args.orgId,
        runId: args.runId,
        type: 'cite_reject',
        message: `Rejected unverified claim for ${args.candidate.name}: ${claim.claim}`,
        data: { competitor: args.candidate.name, claim: claim.claim, url: claim.source_url },
      });
    }
  }

  return { verifiedClaims, rejectedClaimsCount };
}

async function verifyPricing(args: {
  orgId: string;
  runId: string;
  candidate: ExtractedCompetitor;
  sourcesByUrl: ReadonlyMap<string, CompetitorSourceEntry>;
}): Promise<NormalizedPricingRow> {
  const fallback: NormalizedPricingRow = {
    model: null,
    tiers: [],
    priceNotes: 'Pricing not public',
    isPublic: false,
    sourceId: null,
    url: null,
    quote: null,
    verified: false,
  };

  const p = args.candidate.pricing;
  if (!p.is_public || !p.quote || !p.source_url) {
    return fallback;
  }

  const source = args.sourcesByUrl.get(p.source_url);
  const check = source
    ? verifyCitation({
        quote: p.quote,
        sourceText: source.text,
        url: source.url,
        fetchedAt: source.fetchedAt,
      })
    : null;

  if (check?.verified && source) {
    return {
      model: p.model,
      tiers: p.tiers,
      priceNotes: p.price_notes,
      isPublic: true,
      sourceId: source.id,
      url: source.url,
      quote: p.quote,
      verified: true,
    };
  }

  await emitAgentEvent({
    orgId: args.orgId,
    runId: args.runId,
    type: 'cite_reject',
    message: `Unverified pricing for ${args.candidate.name} downgraded to 'Pricing not public'`,
    data: { competitor: args.candidate.name, url: p.source_url },
  });

  return fallback;
}

/**
 * Pure-code citation verification and transactional Postgres persistence
 * for a discovered competitor, its claims, and its pricing (COM-01..COM-03).
 */
export async function verifyAndPersistCompetitor(args: {
  orgId: string;
  productId: string;
  runId: string;
  candidate: ExtractedCompetitor;
  sourcesByUrl: ReadonlyMap<string, CompetitorSourceEntry>;
}): Promise<Result<PersistCompetitorResult, AppError>> {
  const { verifiedClaims, rejectedClaimsCount } = await verifyClaims(args);
  const pricing = await verifyPricing(args);

  try {
    const competitorId = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: competitors.id })
        .from(competitors)
        .where(
          and(
            eq(competitors.orgId, args.orgId),
            eq(competitors.productId, args.productId),
            sql`lower(${competitors.name}) = ${args.candidate.name.toLowerCase()}`,
          ),
        )
        .limit(1);

      let id: string;
      if (existing) {
        await tx
          .update(competitors)
          .set({
            domain: args.candidate.domain,
            category: args.candidate.kind,
            positioning: args.candidate.summary,
            isDemo: false,
          })
          .where(eq(competitors.id, existing.id));
        id = existing.id;
      } else {
        const [inserted] = await tx
          .insert(competitors)
          .values({
            orgId: args.orgId,
            productId: args.productId,
            name: args.candidate.name,
            domain: args.candidate.domain,
            category: args.candidate.kind,
            positioning: args.candidate.summary,
            isDemo: false,
          })
          .returning({ id: competitors.id });
        if (!inserted) throw new Error('Failed to insert competitor');
        id = inserted.id;
      }

      await tx.delete(competitorClaims).where(eq(competitorClaims.competitorId, id));
      await tx.delete(competitorPricing).where(eq(competitorPricing.competitorId, id));

      if (verifiedClaims.length > 0) {
        await tx.insert(competitorClaims).values(
          verifiedClaims.map((c) => ({
            orgId: args.orgId,
            competitorId: id,
            category: c.category,
            claim: c.claim,
            sourceId: c.sourceId,
            url: c.url,
            quote: c.quote,
            verified: true,
          })),
        );
      }

      await tx.insert(competitorPricing).values({
        orgId: args.orgId,
        competitorId: id,
        tierName: pricing.tiers[0] ?? null,
        priceText: pricing.priceNotes,
        packaging: pricing.model,
        isPublic: pricing.isPublic,
        sourceId: pricing.sourceId,
      });

      return id;
    });

    await syncCompetitorToGraph({
      orgId: args.orgId,
      product: { id: args.productId, name: 'Product' },
      competitor: {
        id: competitorId,
        name: args.candidate.name,
        category: args.candidate.kind,
        domain: args.candidate.domain,
      },
    });

    await syncCompetitorToGraph({
      orgId: args.orgId,
      product: { id: args.productId, name: 'Product' },
      competitor: {
        id: competitorId,
        name: args.candidate.name,
        category: args.candidate.kind,
        domain: args.candidate.domain,
      },
    });

    await emitAgentEvent({
      orgId: args.orgId,
      runId: args.runId,
      type: 'cite_ok',
      message: `Saved competitor ${args.candidate.name} (${args.candidate.kind}) with ${verifiedClaims.length} verified claim(s)`,
      data: {
        competitorId,
        kind: args.candidate.kind,
        verifiedClaimsCount: verifiedClaims.length,
        pricingIsPublic: pricing.isPublic,
      },
    });

    return ok({
      competitorId,
      verifiedClaimsCount: verifiedClaims.length,
      rejectedClaimsCount,
      pricingIsPublic: pricing.isPublic,
    });
  } catch (error) {
    logger.error(
      { orgId: args.orgId, runId: args.runId, competitor: args.candidate.name, err: String(error) },
      'failed to persist verified competitor',
    );
    return err(new AppError('INTERNAL', 'Failed to persist competitor'));
  }
}
