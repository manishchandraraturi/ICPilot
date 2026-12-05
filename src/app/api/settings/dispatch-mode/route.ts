import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { organizations } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { ok } from '@/lib/result';

const DispatchModeSchema = z
  .object({
    dispatchMode: z.enum(['dry_run', 'sandbox', 'live']),
    confirmationPhrase: z.string().optional(),
  })
  .strict();

export async function PATCH(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return jsonError(auth.error);
  }
  if (auth.value.role !== 'admin') {
    return jsonError(new AppError('FORBIDDEN', 'Admin role required to change dispatch mode'));
  }

  let parsedBody: z.infer<typeof DispatchModeSchema>;
  try {
    const parsed = DispatchModeSchema.safeParse(await req.json());
    if (!parsed.success) {
      return jsonError(new AppError('VALIDATION', 'Invalid dispatch mode payload'));
    }
    parsedBody = parsed.data;
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  if (
    parsedBody.dispatchMode === 'live' &&
    parsedBody.confirmationPhrase !== 'ENABLE LIVE DISPATCH'
  ) {
    return jsonError(
      new AppError('VALIDATION', 'Must type ENABLE LIVE DISPATCH to enable live mode'),
    );
  }

  const db = getDb();
  await db
    .update(organizations)
    .set({ dispatchMode: parsedBody.dispatchMode })
    .where(eq(organizations.id, auth.value.orgId));

  return resultToResponse(ok({ dispatchMode: parsedBody.dispatchMode }));
}
