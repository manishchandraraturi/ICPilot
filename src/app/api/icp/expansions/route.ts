import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { generateExpansionSegments } from '@/lib/icp';
import { llmRateLimiter } from '@/lib/rate-limit';

const bodySchema = z
  .object({
    icpVersionId: z.string().uuid(),
  })
  .strict();

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const limit = llmRateLimiter.consume(auth.value.userId);
  if (!limit.ok) return jsonError(limit.error);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid expansion generation payload'));
  }

  const res = await generateExpansionSegments({
    orgId: auth.value.orgId,
    icpVersionId: parsed.data.icpVersionId,
  });
  return resultToResponse(res);
}
