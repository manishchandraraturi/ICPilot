export {
  type CopyValidationResult,
  type OutreachChannel,
  type PersonaRule,
  type PersonaTier,
  type SequenceStepConfig,
} from './types';
export {
  DEFAULT_SEQUENCE_STEPS,
  PERSONA_RULES,
  buildVariantId,
  classifyPersonaTier,
} from './persona-rules';
export { validateOutreachCopy } from './validator';
