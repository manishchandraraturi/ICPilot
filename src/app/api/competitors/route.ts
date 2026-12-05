import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { competitorKindSchema, listCompetitorsForOrg } from '@/lib/competitors';
import { errorToJson, toHttpStatus } from '@/lib/errors';

const querySchema = z
  .object({
    includeDemo: z.enum(['true', 'false']).optional(),
    category: competitorKindSchema.optional(),
  })
  .strict();

export async function GET(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
  }

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    includeDemo: url.searchParams.get('includeDemo') ?? undefined,
    category: url.searchParams.get('category') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid competitors query parameters' } },
      { status: 400 },
    );
  }

  const res = await listCompetitorsForOrg({
    orgId: auth.value.orgId,
    includeDemo: parsed.data.includeDemo === 'true',
    category: parsed.data.category,
  });

  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json({ ok: true, data: res.value });
}
