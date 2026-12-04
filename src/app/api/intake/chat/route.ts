import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { runIntakeChatTurn } from '@/lib/intake';
import { llmRateLimiter } from '@/lib/rate-limit';

const chatBodySchema = z
  .object({
    message: z.string().trim().min(1).max(4000),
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

  const parsed = chatBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      new AppError('VALIDATION', 'Invalid chat message payload', {
        details: { issues: parsed.error.issues.map((i) => i.message) },
      }),
    );
  }

  const res = await runIntakeChatTurn({
    orgId: auth.value.orgId,
    userMessage: parsed.data.message,
  });

  return resultToResponse(res);
}
