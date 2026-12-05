import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { enrichLeadById } from '@/lib/enrichment';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { ok } from '@/lib/result';

export const maxDuration = 60;

const RunEnrichmentBodySchema = z
  .object({
    leadIds: z.array(z.string().uuid()).min(1).max(25),
    fields: z.array(z.enum(['email', 'linkedin', 'domain', 'hq'])).min(1).max(4).optional(),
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

  const results = [];
  for (const leadId of parsedBody.leadIds) {
    const res = await enrichLeadById({
      orgId: auth.value.orgId,
      leadId,
      fields: parsedBody.fields,
    });
    if (!res.ok) {
      return resultToResponse(res);
    }
    results.push(res.value);
  }

  return resultToResponse(
    ok({
      enrichedCount: results.length,
      results,
    }),
  );
}
