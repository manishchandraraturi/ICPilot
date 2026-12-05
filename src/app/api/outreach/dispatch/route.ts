import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { dispatchApprovedMessage } from '@/lib/dispatch';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';

export const maxDuration = 60;

const DispatchBodySchema = z
  .object({
    messageId: z.string().uuid(),
    recipientEmail: z.string().email(),
    physicalAddress: z.string().max(240).optional(),
  })
  .strict();

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return jsonError(auth.error);
  }

  let parsedBody: z.infer<typeof DispatchBodySchema>;
  try {
    const parsed = DispatchBodySchema.safeParse(await req.json());
    if (!parsed.success) {
      return jsonError(new AppError('VALIDATION', 'Invalid dispatch request body'));
    }
    parsedBody = parsed.data;
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  const res = await dispatchApprovedMessage({
    orgId: auth.value.orgId,
    messageId: parsedBody.messageId,
    recipientEmail: parsedBody.recipientEmail,
    physicalAddress: parsedBody.physicalAddress,
  });

  return resultToResponse(res);
}
