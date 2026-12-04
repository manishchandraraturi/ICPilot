import type { z } from 'zod';
import type {
  competitorExtractionOutputSchema,
  competitorKindSchema,
  competitorQueryPlanSchema,
  extractedClaimSchema,
  extractedCompetitorSchema,
  extractedPricingSchema,
} from './schema';

export type CompetitorKind = z.infer<typeof competitorKindSchema>;
export type ExtractedClaim = z.infer<typeof extractedClaimSchema>;
export type ExtractedPricing = z.infer<typeof extractedPricingSchema>;
export type ExtractedCompetitor = z.infer<typeof extractedCompetitorSchema>;
export type CompetitorExtractionOutput = z.infer<typeof competitorExtractionOutputSchema>;
export type CompetitorQueryPlan = z.infer<typeof competitorQueryPlanSchema>;

export interface CompetitorSourceEntry {
  id: string;
  url: string;
  text: string;
  fetchedAt: string;
}

export interface PersistCompetitorResult {
  competitorId: string;
  verifiedClaimsCount: number;
  rejectedClaimsCount: number;
  pricingIsPublic: boolean;
}

export interface DiscoverCompetitorsResult {
  runId: string;
  productId: string;
  competitorsSaved: number;
  verifiedClaims: number;
  rejectedClaims: number;
}
