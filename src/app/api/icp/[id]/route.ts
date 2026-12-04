import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { icpFieldsSchema, updateIcpVersionAsNewVersion } from '@/lib/icp';

const paramsSchema = z.object({ id: z.string().uuid() });

const patchBodySchema = z
  .object({
    fields: icpFieldsSchema,
    editedPaths: z.array(z.string().min(1)).optional(),
  })
  .strict();

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const parsedParams = paramsSchema.safeParse(await context.params);
  if (!parsedParams.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid ICP version ID'));
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  const parsedBody = patchBodySchema.safeParse(body);
  if (!parsedBody.success) {
    return jsonError(
      new AppError('VALIDATION', 'Invalid ICP update payload', {
        details: { issues: parsedBody.error.issues.map((i) => i.message) },
      }),
    );
  }

  const res = await updateIcpVersionAsNewVersion({
    orgId: auth.value.orgId,
    icpVersionId: parsedParams.data.id,
    fields: parsedBody.data.fields,
    editedPaths: parsedBody.data.editedPaths,
  });

  return resultToResponse(res);
}
