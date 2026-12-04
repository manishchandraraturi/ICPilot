export {
  bestWindowTokenSimilarity,
  normaliseCitationText,
  quoteMentionsCompany,
  quoteMentionsTitle,
  tokenSetSimilarity,
} from './citation-text';
export {
  verifyCandidateCitations,
  verifyCitation,
  type CandidateVerificationOutcome,
  type SourceLookupEntry,
  type VerifiedCitationResult,
  type VerifiedLeadCitation,
} from './citation-verifier';
export { extractCandidatesFromChunks } from './extractor';
export { planDiscoveryQueries } from './query-planner';
export {
  DEFAULT_DISCOVERY_BUDGET,
  DOMAIN_REGEX,
  candidateExtractionOutputSchema,
  candidatePersonSchema,
  candidateSignalSchema,
  discoveryBudgetSchema,
  discoveryCandidateSchema,
  plannedQuerySchema,
  queryPlanOutputSchema,
  type DiscoveryBudget,
  type DiscoveryCandidate,
  type PlannedDiscoveryQuery,
} from './schema';
