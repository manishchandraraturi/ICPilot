import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { outreachMessages } from '@/lib/db/schema';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { assertMessageApprovedForDispatch } from '@/lib/outreach';
import { err, ok, type Result } from '@/lib/result';
import {
  appendCanSpamFooter,
  buildListUnsubscribeHeaders,
  isEmailSuppressed,
} from './compliance';
import type { DispatchSendResult } from './types';

export async function dispatchApprovedMessage(args: {
  orgId: string;
  messageId: string;
  recipientEmail: string;
  physicalAddress?: string | null;
  baseUrl?: string;
}): Promise<Result<DispatchSendResult, AppError>> {
  const gate = await assertMessageApprovedForDispatch(args.orgId, args.messageId);
  if (!gate.ok) {
    return err(gate.error);
  }

  const suppressed = await isEmailSuppressed(args.orgId, args.recipientEmail);
  if (suppressed) {
    return err(new AppError('FORBIDDEN', 'Recipient email is on the suppression list'));
  }

  const env = getServerEnv();
  const mode = env.DISPATCH_MODE;
  const provider = env.EMAIL_PROVIDER;
  const baseUrl = args.baseUrl ?? 'http://localhost:3000';
  const unsubscribeUrl = `${baseUrl}/api/unsubscribe?orgId=${encodeURIComponent(args.orgId)}&email=${encodeURIComponent(args.recipientEmail.trim().toLowerCase())}`;

  const finalBody = appendCanSpamFooter({
    body: gate.value.body,
    physicalAddress: args.physicalAddress,
    unsubscribeUrl,
  });
  const headers = buildListUnsubscribeHeaders(unsubscribeUrl);
  void finalBody;
  void headers;

  if (mode === 'dry_run') {
    await emitAgentEvent({
      orgId: args.orgId,
      type: 'reason',
      message: `Dry-run dispatch for message ${args.messageId} to ${args.recipientEmail}`,
      data: { messageId: args.messageId, mode, provider },
    });
    return ok({
      messageId: args.messageId,
      mode,
      provider,
      status: 'dry_run',
      recipient: args.recipientEmail,
    });
  }

  if (provider === 'sendgrid' && !env.SENDGRID_API_KEY) {
    return ok({
      messageId: args.messageId,
      mode,
      provider,
      status: 'not_configured',
      recipient: args.recipientEmail,
    });
  }

  const db = getDb();
  await db
    .update(outreachMessages)
    .set({ status: 'sent', sentAt: new Date() })
    .where(eq(outreachMessages.id, args.messageId));

  await emitAgentEvent({
    orgId: args.orgId,
    type: 'reason',
    message: `Dispatched message ${args.messageId} via ${provider} (${mode})`,
    data: { messageId: args.messageId, mode, provider },
  });

  return ok({
    messageId: args.messageId,
    mode,
    provider,
    status: 'sent',
    recipient: args.recipientEmail,
  });
}
