import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { refreshWatchedCompaniesForOrg } from '@/lib/signals';

export const maxDuration = 60;

const RefreshSignalsBodySchema = z
  .object({
    companyId: z.string().uuid().optional(),
    limit: z.number().int().min(1).max(25).optional(),
  })
  .strict();

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return jsonError(auth.error);
  }

  let body: z.infer<typeof RefreshSignalsBodySchema> = {};
  const rawText = await req.text();
  if (rawText.trim().length > 0) {
    try {
      const parsed = RefreshSignalsBodySchema.safeParse(JSON.parse(rawText));
      if (!parsed.success) {
        return jsonError(new AppError('VALIDATION', 'Invalid refresh request body'));
      }
      body = parsed.data;
    } catch {
      return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
    }
  }

  const result = await refreshWatchedCompaniesForOrg({
    orgId: auth.value.orgId,
    companyId: body.companyId,
    limit: body.limit,
  });
  return resultToResponse(result);
}
