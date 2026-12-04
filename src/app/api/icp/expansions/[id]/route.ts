import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { decideExpansionSegment, expansionDecisionSchema } from '@/lib/icp';

const paramsSchema = z.object({ id: z.string().uuid() });

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const parsedParams = paramsSchema.safeParse(await context.params);
  if (!parsedParams.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid expansion ID'));
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  const parsedBody = expansionDecisionSchema.safeParse(body);
  if (!parsedBody.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid expansion decision payload'));
  }

  const res = await decideExpansionSegment({
    orgId: auth.value.orgId,
    expansionId: parsedParams.data.id,
    userId: auth.value.userId,
    action: parsedBody.data.action,
    patch: parsedBody.data.patch,
  });

  return resultToResponse(res);
}
