import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { getLeadDetailForOrg } from '@/lib/discovery';
import { errorToJson, toHttpStatus } from '@/lib/errors';

const uuidSchema = z.string().uuid();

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

  return NextResponse.json({ citations: res.value.citations });
}
