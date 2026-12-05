import { z } from 'zod';

export const outreachDraftPayloadSchema = z
  .object({
    stepIndex: z.number().int().min(1).max(10),
    channel: z.enum(['email', 'linkedin']),
    templateId: z.string().trim().min(1),
    valuePropId: z.string().trim().min(1),
    variantId: z.string().trim().min(3),
    subject: z.string().trim().max(160).nullable(),
    body: z.string().trim().min(10).max(2000),
    signalIds: z.array(z.string().uuid()).min(1).max(10),
  })
  .strict();

export type OutreachDraftPayload = z.infer<typeof outreachDraftPayloadSchema>;
