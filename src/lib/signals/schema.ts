import { z } from 'zod';
import { SIGNAL_TYPES } from './types';

export const extractedSignalItemSchema = z
  .object({
    type: z.enum(SIGNAL_TYPES),
    title: z.string().trim().min(4).max(240),
    detail: z.string().trim().max(600).nullable().default(null),
    strength: z.number().min(0).max(1).default(0.7),
    quote: z.string().trim().min(8).max(400),
    source_url: z.string().url(),
    detected_at: z.string().datetime().nullable().default(null),
  })
  .strict();

export const extractedCompetitorUsageSchema = z
  .object({
    competitor_name: z.string().trim().min(2).max(160),
    quote: z.string().trim().min(8).max(400),
    source_url: z.string().url(),
  })
  .strict();

export const signalExtractionOutputSchema = z
  .object({
    signals: z.array(extractedSignalItemSchema).max(15).default([]),
    competitor_usages: z.array(extractedCompetitorUsageSchema).max(8).default([]),
  })
  .strict();

export type ExtractedSignalItem = z.infer<typeof extractedSignalItemSchema>;
export type ExtractedCompetitorUsage = z.infer<typeof extractedCompetitorUsageSchema>;
export type SignalExtractionOutput = z.infer<typeof signalExtractionOutputSchema>;
