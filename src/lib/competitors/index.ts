export {
  citedComparisonPointSchema,
  competitorDifferentiationOutputSchema,
  generateCompetitorDifferentiation,
  verifyComparisonPoints,
  type CitedComparisonPoint,
  type VerifiedComparisonPoint,
} from './differentiation';
export { discoverCompetitors } from './discover';
export {
  COMPETITORS_JOB_TYPE,
  competitorsJobParamsSchema,
  createCompetitorsStepHandler,
  type CompetitorsJobDeps,
} from './job-handler';
export { verifyAndPersistCompetitor } from './persist';
export {
  buildCompetitorLandscapeSummary,
  listCompetitorsForOrg,
  type CompetitorDetailItem,
  type CompetitorLandscapeSummary,
} from './query';
export { startCompetitorRun, type StartCompetitorRunParams } from './run';
export {
  COMPETITOR_DOMAIN_REGEX,
  competitorExtractionOutputSchema,
  competitorKindSchema,
  competitorQueryPlanSchema,
  extractedClaimSchema,
  extractedCompetitorSchema,
  extractedPricingSchema,
} from './schema';
export type {
  CompetitorExtractionOutput,
  CompetitorKind,
  CompetitorQueryPlan,
  CompetitorSourceEntry,
  DiscoverCompetitorsResult,
  ExtractedClaim,
  ExtractedCompetitor,
  ExtractedPricing,
  PersistCompetitorResult,
} from './types';
