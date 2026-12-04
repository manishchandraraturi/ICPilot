export {
  EMPTY_INTAKE_DATA,
  ICP_GENERATION_MIN_COMPLETENESS,
  INTAKE_REQUIRED_FIELDS,
  computeIntakeCompleteness,
  intakeDataSchema,
  intakePricingSchema,
  referenceCustomerSchema,
  type IntakeData,
  type IntakePricing,
  type ReferenceCustomer,
} from './schema';
export { getOrCreateActiveIntake, saveIntakeForm, type IntakeRecord } from './service';
