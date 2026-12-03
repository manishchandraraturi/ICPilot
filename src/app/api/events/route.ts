import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { listAgentEvents } from '@/lib/events';
import { jsonError, jsonOk } from '@/lib/http/api-response';

const querySchema = z
  .object({
    runId: z.string().uuid().optional(),
    afterId: z.coerce.number().int().nonnegative().optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

export async function GET(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const url = new URL(req.url);
  const rawQuery: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    rawQuery[key] = value;
  });

  const parsed = querySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid events query parameters'));
  }

  const res = await listAgentEvents({
    orgId: auth.value.orgId,
    runId: parsed.data.runId,
    afterId: parsed.data.afterId,
    limit: parsed.data.limit,
  });

  if (!res.ok) return jsonError(res.error);
  return jsonOk({ orgId: auth.value.orgId, events: res.value });
}
