import { z } from 'zod';
import { isValidNaicsCode } from './naics';
import { isValidSicCode } from './sic';

export const icpEvidenceSchema = z
  .object({
    kind: z.enum(['intake', 'source']),
    ref: z.string().min(1),
    quote: z.string().min(1),
  })
  .strict();

export function icpFieldSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z
    .object({
      value: valueSchema,
      confidence: z.number().min(0).max(1),
      rationale: z.string().trim().min(1),
      evidence: z.array(icpEvidenceSchema).default([]),
    })
    .strict();
}

export function icpRawFieldSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z
    .object({
      value: valueSchema,
      rationale: z.string().trim().min(1),
      specificity: z.enum(['concrete', 'broad', 'vague']),
      evidence: z.array(icpEvidenceSchema).default([]),
    })
    .strict();
}

export const industryValueSchema = z
  .object({
    name: z.string().min(1),
    naics_code: z.string().refine(isValidNaicsCode, 'Unknown NAICS code'),
    sic_code: z.string().refine(isValidSicCode, 'Unknown SIC code'),
  })
  .strict();

export const headcountTierValueSchema = z
  .object({
    label: z.string().min(1),
    min_employees: z.number().int().nonnegative(),
    max_employees: z.number().int().positive().nullable(),
  })
  .strict();

export const revenueBandValueSchema = z
  .object({
    label: z.string().min(1),
    min_arr_usd: z.number().nonnegative(),
    max_arr_usd: z.number().positive().nullable(),
  })
  .strict();

export const personaValueSchema = z
  .object({
    role_label: z.string().min(1),
    titles: z.array(z.string().min(1)).min(1),
    seniority: z.enum(['c_level', 'vp', 'director', 'manager', 'ic']),
  })
  .strict();

export const triggerEventValueSchema = z
  .object({
    type: z.enum([
      'funding',
      'job_posting',
      'exec_hire',
      'tech_change',
      'churn_risk',
      'renewal_window',
      'pricing_change',
      'press_mention',
    ]),
    description: z.string().min(1),
    weight: z.number().min(0).max(1),
  })
  .strict();

export const geographyValueSchema = z
  .object({
    region: z.string().min(1),
    countries: z.array(z.string().min(1)).min(1),
  })
  .strict();

export const icpRawOutputSchema = z
  .object({
    industries: z.array(icpRawFieldSchema(industryValueSchema)).min(1),
    headcount_tiers: z.array(icpRawFieldSchema(headcountTierValueSchema)).min(1),
    revenue_bands: z.array(icpRawFieldSchema(revenueBandValueSchema)).min(1),
    personas: z.array(icpRawFieldSchema(personaValueSchema)).min(1),
    trigger_events: z.array(icpRawFieldSchema(triggerEventValueSchema)).min(1),
    geography: z.array(icpRawFieldSchema(geographyValueSchema)).min(1),
  })
  .strict();

export const icpFieldsSchema = z
  .object({
    industries: z.array(icpFieldSchema(industryValueSchema)).min(1),
    headcount_tiers: z.array(icpFieldSchema(headcountTierValueSchema)).min(1),
    revenue_bands: z.array(icpFieldSchema(revenueBandValueSchema)).min(1),
    personas: z.array(icpFieldSchema(personaValueSchema)).min(1),
    trigger_events: z.array(icpFieldSchema(triggerEventValueSchema)).min(1),
    geography: z.array(icpFieldSchema(geographyValueSchema)).min(1),
  })
  .strict();

export type IcpFields = z.infer<typeof icpFieldsSchema>;
export type IcpRawOutput = z.infer<typeof icpRawOutputSchema>;

export interface IcpVersionRecord {
  id: string;
  orgId: string;
  productId: string;
  version: number;
  status: 'draft' | 'approved' | 'archived';
  fields: IcpFields;
  approvedAt: string | null;
  createdAt: string;
}
