import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { approveIcpVersion } from '@/lib/icp';

const paramsSchema = z.object({ id: z.string().uuid() });

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const parsedParams = paramsSchema.safeParse(await context.params);
  if (!parsedParams.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid ICP version ID'));
  }

  const res = await approveIcpVersion({
    orgId: auth.value.orgId,
    icpVersionId: parsedParams.data.id,
    userId: auth.value.userId,
  });

  return resultToResponse(res);
}
