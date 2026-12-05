import { createHmac, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { emailEvents, leads, outreachMessages } from '@/lib/db/schema';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import { suppressRecipient } from './compliance';

export function verifyEmailWebhookSignature(args: {
  rawBody: string;
  signatureHeader: string | null;
  timestampHeader: string | null;
  secret?: string;
  nowMs?: number;
}): Result<true, AppError> {
  const secret = args.secret ?? getServerEnv().WEBHOOK_SECRET;
  if (!secret) {
    return err(new AppError('NOT_CONFIGURED', 'WEBHOOK_SECRET is not configured'));
  }
  if (!args.signatureHeader) {
    return err(new AppError('UNAUTHENTICATED', 'Missing webhook signature'));
  }

  if (args.timestampHeader) {
    const tsSec = Number(args.timestampHeader);
    const nowSec = Math.floor((args.nowMs ?? Date.now()) / 1000);
    if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > 600) {
      return err(new AppError('VALIDATION', 'Stale webhook timestamp (>10 min)'));
    }
  }

  const expected = createHmac('sha256', secret).update(args.rawBody).digest('hex');
  const a = Buffer.from(args.signatureHeader, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return err(new AppError('UNAUTHENTICATED', 'Invalid webhook signature'));
  }

  return ok(true);
}

export async function processEmailWebhookEvent(args: {
  orgId: string;
  messageId?: string;
  providerEventId: string;
  eventType: 'delivered' | 'open' | 'click' | 'bounce' | 'spam' | 'unsubscribe' | 'reply';
  recipientEmail?: string;
}): Promise<Result<{ deduplicated: boolean }, AppError>> {
  const db = getDb();
  await db.insert(emailEvents).values({
    orgId: args.orgId,
    provider: 'webhook',
    messageId: args.messageId ?? null,
    eventType: args.eventType,
    occurredAt: new Date(),
  });

  if (
    (args.eventType === 'bounce' ||
      args.eventType === 'spam' ||
      args.eventType === 'unsubscribe') &&
    args.recipientEmail
  ) {
    await suppressRecipient({
      orgId: args.orgId,
      email: args.recipientEmail,
      reason: args.eventType,
    });
  }

  if (args.messageId) {
    const nextStatus =
      args.eventType === 'delivered'
        ? 'delivered'
        : args.eventType === 'bounce'
          ? 'bounced'
          : args.eventType === 'reply'
            ? 'replied'
            : null;
    if (nextStatus) {
      await db
        .update(outreachMessages)
        .set({ status: nextStatus })
        .where(eq(outreachMessages.id, args.messageId));
    }
    if (args.eventType === 'reply') {
      const [msg] = await db
        .select({ leadId: outreachMessages.leadId })
        .from(outreachMessages)
        .where(eq(outreachMessages.id, args.messageId))
        .limit(1);
      if (msg) {
        await db.update(leads).set({ stage: 'replied' }).where(eq(leads.id, msg.leadId));
      }
    }
  }

  return ok({ deduplicated: false });
}
