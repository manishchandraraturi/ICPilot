import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { getLeadDetailForOrg, updateLeadStageByRep } from '@/lib/discovery';
import { errorToJson, toHttpStatus } from '@/lib/errors';

const uuidSchema = z.string().uuid();
const patchBodySchema = z
  .object({
    stage: z.enum([
      'matched',
      'enriched',
      'drafted',
      'approved',
      'sent',
      'replied',
      'qualified',
      'lost',
    ]),
  })
  .strict();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid lead id' } },
      { status: 400 },
    );
  }

  const res = await getLeadDetailForOrg(auth.value.orgId, id);
  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json({ lead: res.value });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid lead id' } },
      { status: 400 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid JSON body' } },
      { status: 400 },
    );
  }

  const parsed = patchBodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid stage update payload' } },
      { status: 400 },
    );
  }

  const res = await updateLeadStageByRep({
    orgId: auth.value.orgId,
    leadId: id,
    userId: auth.value.userId,
    stage: parsed.data.stage,
  });

  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json(res.value);
}
