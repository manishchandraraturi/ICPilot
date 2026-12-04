import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, jsonOk, resultToResponse } from '@/lib/http/api-response';
import { generateIcpVersion, listIcpVersions } from '@/lib/icp';
import { getOrCreateActiveIntake } from '@/lib/intake';
import { llmRateLimiter } from '@/lib/rate-limit';

const postBodySchema = z
  .object({
    productId: z.string().uuid().optional(),
  })
  .strict();

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const intakeRes = await getOrCreateActiveIntake(auth.value.orgId);
  if (!intakeRes.ok) return jsonError(intakeRes.error);

  const versionsRes = await listIcpVersions(auth.value.orgId, intakeRes.value.productId);
  if (!versionsRes.ok) return jsonError(versionsRes.error);

  return jsonOk({
    productId: intakeRes.value.productId,
    completeness: intakeRes.value.completeness,
    versions: versionsRes.value,
  });
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const limit = llmRateLimiter.consume(auth.value.userId);
  if (!limit.ok) return jsonError(limit.error);

  let rawBody: unknown = {};
  try {
    const text = await req.text();
    if (text.trim().length > 0) rawBody = JSON.parse(text);
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  const parsed = postBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid ICP generation payload'));
  }

  const res = await generateIcpVersion({
    orgId: auth.value.orgId,
    productId: parsed.data.productId,
  });
  return resultToResponse(res);
}
