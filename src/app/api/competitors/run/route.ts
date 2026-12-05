import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth/session';
import { competitorsJobParamsSchema, startCompetitorRun } from '@/lib/competitors';
import { errorToJson, toHttpStatus } from '@/lib/errors';
import { llmRateLimiter } from '@/lib/rate-limit';

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
  }

  const rate = llmRateLimiter.consume(auth.value.userId);
  if (!rate.ok) {
    return NextResponse.json(errorToJson(rate.error), { status: toHttpStatus(rate.error.code) });
  }

  let body: unknown = undefined;
  const text = await request.text();
  if (text.trim().length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: { code: 'VALIDATION', message: 'Invalid JSON body' } },
        { status: 400 },
      );
    }
  }

  const parsed = competitorsJobParamsSchema.optional().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid competitor run parameters' } },
      { status: 400 },
    );
  }

  const res = await startCompetitorRun({
    orgId: auth.value.orgId,
    params: parsed.data,
  });

  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json({ ok: true, data: res.value }, { status: 201 });
}
