import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import {
  getOrCreateActiveIntake,
  intakeDataSchema,
  listIntakeMessages,
  saveIntakeForm,
} from '@/lib/intake';

const putBodySchema = z
  .object({
    productId: z.string().uuid().optional(),
    data: intakeDataSchema,
  })
  .strict();

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const res = await getOrCreateActiveIntake(auth.value.orgId);
  if (!res.ok) return jsonError(res.error);

  const msgRes = await listIntakeMessages(auth.value.orgId, res.value.intakeId);
  if (!msgRes.ok) return jsonError(msgRes.error);

  return resultToResponse({
    ok: true,
    value: { ...res.value, messages: msgRes.value },
  });
}

export async function PUT(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  const parsed = putBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      new AppError('VALIDATION', 'Invalid intake payload', {
        details: { issues: parsed.error.issues.map((i) => i.message) },
      }),
    );
  }

  const res = await saveIntakeForm({
    orgId: auth.value.orgId,
    productId: parsed.data.productId,
    data: parsed.data.data,
  });

  if (res.ok) {
    await emitAgentEvent({
      orgId: auth.value.orgId,
      type: 'reason',
      message: `Product intake updated (completeness ${Math.round(res.value.completeness * 100)}%)`,
      data: {
        productId: res.value.productId,
        completeness: res.value.completeness,
        missingCount: res.value.missingFields.length,
      },
    });
  }

  return resultToResponse(res);
}
