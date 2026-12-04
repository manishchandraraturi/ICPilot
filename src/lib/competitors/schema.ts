import { z } from 'zod';

export const competitorKindSchema = z.enum(['direct', 'indirect', 'alternative']);

export const COMPETITOR_DOMAIN_REGEX = /^[a-z0-9.-]+\.[a-z]{2,}$/;

export const extractedClaimSchema = z
  .object({
    category: z
      .enum(['positioning', 'feature', 'performance', 'security', 'integration', 'other'])
      .default('positioning'),
    claim: z.string().trim().min(4).max(300),
    quote: z.string().trim().min(8).max(400),
    source_url: z.string().url(),
  })
  .strict();

export const extractedPricingSchema = z
  .object({
    is_public: z.boolean(),
    model: z.string().trim().min(1).max(120).nullable().default(null),
    tiers: z.array(z.string().trim().min(1).max(120)).default([]),
    price_notes: z.string().trim().min(1).max(300).nullable().default(null),
    quote: z.string().trim().min(8).max(400).nullable().default(null),
    source_url: z.string().url().nullable().default(null),
  })
  .strict();

export const extractedCompetitorSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    domain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(COMPETITOR_DOMAIN_REGEX, 'Invalid competitor domain')
      .nullable()
      .default(null),
    kind: competitorKindSchema,
    summary: z.string().trim().min(8).max(600),
    claims: z.array(extractedClaimSchema).max(10).default([]),
    pricing: extractedPricingSchema.default({
      is_public: false,
      model: null,
      tiers: [],
      price_notes: 'Pricing not public',
      quote: null,
      source_url: null,
    }),
  })
  .strict();

export const competitorExtractionOutputSchema = z
  .object({
    competitors: z.array(extractedCompetitorSchema).max(15),
  })
  .strict();

export const competitorQueryPlanSchema = z
  .object({
    queries: z.array(z.string().trim().min(3).max(200)).min(1).max(8),
  })
  .strict();
