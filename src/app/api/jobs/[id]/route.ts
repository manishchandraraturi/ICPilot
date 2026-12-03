import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { getJob } from '@/lib/jobs';

const paramsSchema = z.object({ id: z.string().uuid() });

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const parsed = paramsSchema.safeParse(await context.params);
  if (!parsed.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid job ID'));
  }

  const res = await getJob(auth.value.orgId, parsed.data.id);
  return resultToResponse(res);
}
