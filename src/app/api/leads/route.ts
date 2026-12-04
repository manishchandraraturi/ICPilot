import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { listLeadsForOrg } from '@/lib/discovery';
import { errorToJson, toHttpStatus } from '@/lib/errors';

const querySchema = z
  .object({
    includeExcluded: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    includeDemo: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    tier: z.enum(['A', 'B', 'C']).optional(),
    stage: z.string().trim().min(1).max(32).optional(),
    search: z.string().trim().max(120).optional(),
  })
  .strict();

export async function GET(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
  }

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    includeExcluded: url.searchParams.get('includeExcluded') ?? undefined,
    includeDemo: url.searchParams.get('includeDemo') ?? undefined,
    tier: url.searchParams.get('tier') ?? undefined,
    stage: url.searchParams.get('stage') ?? undefined,
    search: url.searchParams.get('search') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid leads query parameters' } },
      { status: 400 },
    );
  }

  const res = await listLeadsForOrg({
    orgId: auth.value.orgId,
    includeExcluded: parsed.data.includeExcluded,
    includeDemo: parsed.data.includeDemo,
    tier: parsed.data.tier,
    stage: parsed.data.stage,
    search: parsed.data.search,
  });

  if (!res.ok) {
    return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
  }

  return NextResponse.json({ leads: res.value });
}
