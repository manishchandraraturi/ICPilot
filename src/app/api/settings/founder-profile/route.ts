import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth/session';
import { errorToJson, toHttpStatus } from '@/lib/errors';
import {
  founderProfileInputSchema,
  getFounderProfile,
  saveFounderProfile,
} from '@/lib/graph';

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
  }

  const res = await getFounderProfile(auth.value.orgId, auth.value.userId);
  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json({ ok: true, data: res.value });
}

export async function PUT(request: Request) {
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

  const parsed = founderProfileInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid founder profile payload' } },
      { status: 400 },
    );
  }

  const res = await saveFounderProfile(auth.value.orgId, auth.value.userId, parsed.data);
  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json({ ok: true, data: res.value });
}
