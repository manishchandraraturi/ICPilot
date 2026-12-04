export {
  computeIcpFieldConfidence,
  verifyEvidenceAgainstCorpus,
  type IcpEvidenceItem,
  type SpecificityLevel,
} from './confidence';
export { approveIcpVersion, updateIcpVersionAsNewVersion } from './editor';
export {
  decideExpansionSegment,
  expansionDecisionSchema,
  expansionKindSchema,
  filterAcceptedExpansions,
  generateExpansionSegments,
  getAcceptedExpansionsForIcp,
  listExpansionSegments,
  type ExpansionKind,
  type ExpansionSegmentRecord,
} from './expansions';
export { generateIcpVersion, listIcpVersions } from './generator';
export {
  OFFICIAL_NAICS_CODES,
  isValidNaicsCode,
  lookupNaics,
  type NaicsEntry,
} from './naics';
export {
  icpEvidenceSchema,
  icpFieldSchema,
  icpFieldsSchema,
  icpRawFieldSchema,
  icpRawOutputSchema,
  type IcpFields,
  type IcpRawOutput,
  type IcpVersionRecord,
} from './schema';
export {
  OFFICIAL_SIC_CODES,
  isValidSicCode,
  lookupSic,
  type SicEntry,
} from './sic';
