import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addEmailToSuppression } from '@/lib/dispatch';
import { AppError } from '@/lib/errors';
import { jsonError } from '@/lib/http/api-response';

const UnsubscribeSchema = z.object({
  orgId: z.string().uuid(),
  email: z.string().email(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = UnsubscribeSchema.safeParse({
    orgId: url.searchParams.get('orgId'),
    email: url.searchParams.get('email'),
  });
  if (!parsed.success) {
    return jsonError(new AppError('VALIDATION', 'Invalid unsubscribe parameters'));
  }

  await addEmailToSuppression({
    orgId: parsed.data.orgId,
    email: parsed.data.email,
    reason: 'unsubscribe',
  });

  return NextResponse.json({ ok: true, unsubscribed: true });
}

export async function POST(req: Request) {
  return GET(req);
}
