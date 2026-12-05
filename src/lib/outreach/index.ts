export {
  type OutreachChannel,
  type OutreachMessageStatus,
  type PersonaMessagingRule,
  type SequenceStepBlueprint,
  type ValuePropositionOption,
} from './types';
export { outreachDraftPayloadSchema, type OutreachDraftPayload } from './schema';
export {
  DEFAULT_BANNED_PHRASES,
  DEFAULT_SEQUENCE_BLUEPRINT,
  PERSONA_MESSAGING_RULES,
  buildVariantId,
  extractValuePropositions,
  resolvePersonaRule,
} from './templates';
export {
  validateOutreachDraft,
  type OutreachValidationResult,
  type OutreachValidationViolation,
  type ValidationViolationCode,
} from './validator';
