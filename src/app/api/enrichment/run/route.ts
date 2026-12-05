import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { enrichLeadsBatch } from '@/lib/enrichment';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';

export const maxDuration = 60;

const RunEnrichmentBodySchema = z
  .object({
    leadIds: z.array(z.string().uuid()).min(1).max(25),
    fields: z.array(z.enum(['email', 'linkedin', 'domain', 'hq'])).min(1).max(4).optional(),
    providerOrder: z
      .array(z.enum(['hunter', 'apollo', 'clearbit', 'prospeo']))
      .min(1)
      .max(4)
      .optional(),
  })
  .strict();

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return jsonError(auth.error);
  }

  let parsedBody: z.infer<typeof RunEnrichmentBodySchema>;
  try {
    const parsed = RunEnrichmentBodySchema.safeParse(await req.json());
    if (!parsed.success) {
      return jsonError(new AppError('VALIDATION', 'Invalid enrichment request body'));
    }
    parsedBody = parsed.data;
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  const res = await enrichLeadsBatch({
    orgId: auth.value.orgId,
    leadIds: parsedBody.leadIds,
    fields: parsedBody.fields,
    providerOrder: parsedBody.providerOrder,
  });

  return resultToResponse(res);
}
