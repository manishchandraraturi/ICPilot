import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { editOutreachDraftBody, reviewOutreachMessage } from '@/lib/outreach';

const PatchMessageBodySchema = z
  .object({
    action: z.enum(['approve', 'edit', 'reject', 'save_draft']),
    subject: z.string().max(160).nullable().optional(),
    body: z.string().min(10).max(2000).optional(),
    reason: z.string().max(400).optional(),
  })
  .strict();

const UuidSchema = z.string().uuid();

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) {
    return jsonError(auth.error);
  }

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return jsonError(new AppError('VALIDATION', 'Invalid message ID'));
  }

  let parsedBody: z.infer<typeof PatchMessageBodySchema>;
  try {
    const parsed = PatchMessageBodySchema.safeParse(await req.json());
    if (!parsed.success) {
      return jsonError(new AppError('VALIDATION', 'Invalid outreach message update body'));
    }
    parsedBody = parsed.data;
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  if (parsedBody.action === 'save_draft') {
    if (!parsedBody.body) {
      return jsonError(new AppError('VALIDATION', 'body is required for save_draft'));
    }
    const res = await editOutreachDraftBody({
      orgId: auth.value.orgId,
      messageId: id,
      userId: auth.value.userId,
      subject: parsedBody.subject,
      body: parsedBody.body,
    });
    return resultToResponse(res);
  }

  const res = await reviewOutreachMessage({
    orgId: auth.value.orgId,
    messageId: id,
    userId: auth.value.userId,
    action: parsedBody.action,
    subject: parsedBody.subject,
    body: parsedBody.body,
    reason: parsedBody.reason,
  });
  return resultToResponse(res);
}
