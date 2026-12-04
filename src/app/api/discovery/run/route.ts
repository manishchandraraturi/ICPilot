import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { discoveryBudgetSchema, startDiscoveryRun } from '@/lib/discovery';
import { errorToJson, toHttpStatus } from '@/lib/errors';

export const maxDuration = 60;

const runBodySchema = z
  .object({
    icpVersionId: z.string().uuid(),
    budget: discoveryBudgetSchema.optional(),
  })
  .strict();

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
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

  const parsed = runBodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid discovery run payload' } },
      { status: 400 },
    );
  }

  const res = await startDiscoveryRun({
    orgId: auth.value.orgId,
    icpVersionId: parsed.data.icpVersionId,
    budget: parsed.data.budget,
  });

  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json(res.value, { status: 201 });
}
