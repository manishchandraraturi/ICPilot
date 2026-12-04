import { z } from 'zod';

export const ICP_GENERATION_MIN_COMPLETENESS = 0.7 as const;

export const referenceCustomerSchema = z
  .object({
    name: z.string().trim().min(1),
    industry: z.string().trim().min(1).nullable().default(null),
    size: z.string().trim().min(1).nullable().default(null),
    outcome: z.string().trim().min(1),
  })
  .strict();

export const intakePricingSchema = z
  .object({
    model: z.string().trim().min(1).nullable().default(null),
    tiers: z.array(z.string().trim().min(1)).default([]),
    acv_min: z.number().nonnegative().nullable().default(null),
    acv_max: z.number().nonnegative().nullable().default(null),
    currency: z.string().trim().min(1).default('USD'),
  })
  .strict()
  .refine(
    (val) => val.acv_min === null || val.acv_max === null || val.acv_min <= val.acv_max,
    { message: 'acv_min must be less than or equal to acv_max' },
  );

export const intakeDataSchema = z
  .object({
    product_name: z.string().trim().min(1).nullable().default(null),
    one_liner: z.string().trim().min(1).nullable().default(null),
    features: z.array(z.string().trim().min(1)).default([]),
    capabilities: z.array(z.string().trim().min(1)).default([]),
    constraints: z.array(z.string().trim().min(1)).default([]),
    reference_customers: z.array(referenceCustomerSchema).default([]),
    pricing: intakePricingSchema.default({
      model: null,
      tiers: [],
      acv_min: null,
      acv_max: null,
      currency: 'USD',
    }),
    geography_notes: z.string().trim().min(1).nullable().default(null),
  })
  .strict();

export type ReferenceCustomer = z.infer<typeof referenceCustomerSchema>;
export type IntakePricing = z.infer<typeof intakePricingSchema>;
export type IntakeData = z.infer<typeof intakeDataSchema>;

export const EMPTY_INTAKE_DATA: IntakeData = {
  product_name: null,
  one_liner: null,
  features: [],
  capabilities: [],
  constraints: [],
  reference_customers: [],
  pricing: {
    model: null,
    tiers: [],
    acv_min: null,
    acv_max: null,
    currency: 'USD',
  },
  geography_notes: null,
};

export const INTAKE_REQUIRED_FIELDS = [
  'product_name',
  'one_liner',
  'features',
  'capabilities',
  'constraints',
  'reference_customers',
  'pricing.model',
  'pricing.acv_range',
] as const;

export function computeIntakeCompleteness(data: IntakeData): {
  missingFields: string[];
  completeness: number;
} {
  const missingFields: string[] = [];
  if (data.product_name === null) missingFields.push('product_name');
  if (data.one_liner === null) missingFields.push('one_liner');
  if (data.features.length === 0) missingFields.push('features');
  if (data.capabilities.length === 0) missingFields.push('capabilities');
  if (data.constraints.length === 0) missingFields.push('constraints');
  if (data.reference_customers.length === 0) missingFields.push('reference_customers');
  if (data.pricing.model === null) missingFields.push('pricing.model');
  if (data.pricing.acv_min === null && data.pricing.acv_max === null) {
    missingFields.push('pricing.acv_range');
  }

  const total = INTAKE_REQUIRED_FIELDS.length;
  const completeness = Number(((total - missingFields.length) / total).toFixed(2));
  return { missingFields, completeness };
}
