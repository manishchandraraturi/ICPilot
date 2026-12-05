import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth/session';
import { errorToJson, toHttpStatus } from '@/lib/errors';
import { rebuildGraphForOrg } from '@/lib/graph';

export const maxDuration = 60;

export async function POST() {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
  }

  const res = await rebuildGraphForOrg(auth.value.orgId);
  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json({ ok: true, data: res.value });
}
