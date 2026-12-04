import { z } from 'zod';

export const DEFAULT_DISCOVERY_BUDGET = {
  maxQueries: 5,
  maxPages: 20,
  maxCandidates: 25,
} as const;

export const discoveryBudgetSchema = z
  .object({
    maxQueries: z.number().int().min(1).max(15).default(DEFAULT_DISCOVERY_BUDGET.maxQueries),
    maxPages: z.number().int().min(1).max(50).default(DEFAULT_DISCOVERY_BUDGET.maxPages),
    maxCandidates: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(DEFAULT_DISCOVERY_BUDGET.maxCandidates),
  })
  .strict();

export const plannedQuerySchema = z
  .object({
    query: z.string().trim().min(3).max(200),
    rationale: z.string().trim().min(3).max(400),
    target_segment: z.string().trim().min(1).max(120).nullable().default(null),
  })
  .strict();

export const queryPlanOutputSchema = z
  .object({
    queries: z.array(plannedQuerySchema).min(1).max(15),
  })
  .strict();

export const DOMAIN_REGEX = /^[a-z0-9.-]+\.[a-z]{2,}$/;

export const candidatePersonSchema = z
  .object({
    full_name: z.string().trim().min(2),
    title: z.string().trim().min(2),
    seniority: z.enum(['c_level', 'vp', 'director', 'manager', 'ic']).nullable().default(null),
    linkedin_url: z.string().url().nullable().default(null),
    person_quote: z.string().trim().min(8).max(400),
    person_source_url: z.string().url(),
  })
  .strict();

export const candidateSignalSchema = z
  .object({
    type: z.enum([
      'funding',
      'job_posting',
      'exec_hire',
      'tech_change',
      'churn_risk',
      'renewal_window',
      'competitor_negative',
      'pricing_change',
      'press_mention',
      'hiring_freeze',
    ]),
    title: z.string().trim().min(3),
    detail: z.string().trim().nullable().default(null),
    quote: z.string().trim().min(8).max(400),
    source_url: z.string().url(),
  })
  .strict();

export const discoveryCandidateSchema = z
  .object({
    company: z.string().trim().min(2),
    domain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(DOMAIN_REGEX, 'Invalid domain syntax')
      .nullable()
      .default(null),
    industry: z.string().trim().nullable().default(null),
    naics: z.string().trim().nullable().default(null),
    employee_count: z.number().int().positive().nullable().default(null),
    hq_location: z.string().trim().nullable().default(null),
    hq_country: z.string().trim().nullable().default(null),
    description: z.string().trim().nullable().default(null),
    company_quote: z.string().trim().min(8).max(400),
    company_source_url: z.string().url(),
    person: candidatePersonSchema.nullable().default(null),
    signal: candidateSignalSchema.nullable().default(null),
  })
  .strict();

export const candidateExtractionOutputSchema = z
  .object({
    candidates: z.array(discoveryCandidateSchema).default([]),
  })
  .strict();

export type DiscoveryBudget = z.infer<typeof discoveryBudgetSchema>;
export type PlannedDiscoveryQuery = z.infer<typeof plannedQuerySchema>;
export type DiscoveryCandidate = z.infer<typeof discoveryCandidateSchema>;
