import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { auditLog, outreachMessages } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { err, ok, type Result } from '@/lib/result';
import { computeOutreachBodyHash } from './generator';
import type { OutreachMessageStatus } from './types';

export async function reviewOutreachMessage(args: {
  orgId: string;
  messageId: string;
  userId: string;
  action: 'approve' | 'edit' | 'reject';
  subject?: string | null;
  body?: string;
  reason?: string;
}): Promise<Result<{ id: string; status: OutreachMessageStatus; bodyHash: string }, AppError>> {
  const db = getDb();
  const [msg] = await db
    .select()
    .from(outreachMessages)
    .where(and(eq(outreachMessages.id, args.messageId), eq(outreachMessages.orgId, args.orgId)))
    .limit(1);

  if (!msg) {
    return err(new AppError('NOT_FOUND', 'Outreach message not found'));
  }

  if (args.action === 'reject') {
    const reason = args.reason?.trim();
    if (!reason) {
      return err(new AppError('VALIDATION', 'Rejection reason is required'));
    }
    await db
      .update(outreachMessages)
      .set({ status: 'rejected', approvedBy: null, approvedAt: null })
      .where(eq(outreachMessages.id, msg.id));

    await db.insert(auditLog).values({
      orgId: args.orgId,
      actorType: 'user',
      actorId: args.userId,
      action: 'outreach.rejected',
      entity: 'outreach_message',
      details: { messageId: msg.id, reason },
    });
    await emitAgentEvent({
      orgId: args.orgId,
      type: 'approval',
      message: `Rejected outreach message ${msg.id}`,
      data: { messageId: msg.id, reason },
    });
    return ok({ id: msg.id, status: 'rejected', bodyHash: msg.bodyHash ?? '' });
  }

  if (args.action === 'approve') {
    const expectedHash = computeOutreachBodyHash(msg.subject, msg.body);
    if (expectedHash !== msg.bodyHash) {
      return err(new AppError('VALIDATION', 'Message body hash mismatch'));
    }
    const now = new Date();
    await db
      .update(outreachMessages)
      .set({ status: 'approved', approvedBy: args.userId, approvedAt: now })
      .where(eq(outreachMessages.id, msg.id));

    await db.insert(auditLog).values({
      orgId: args.orgId,
      actorType: 'user',
      actorId: args.userId,
      action: 'outreach.approved',
      entity: 'outreach_message',
      details: { messageId: msg.id },
    });
    await emitAgentEvent({
      orgId: args.orgId,
      type: 'approval',
      message: `Approved outreach message ${msg.id}`,
      data: { messageId: msg.id },
    });
    return ok({ id: msg.id, status: 'approved', bodyHash: msg.bodyHash ?? '' });
  }

  const nextBody = args.body?.trim();
  if (!nextBody) {
    return err(new AppError('VALIDATION', 'Edited body is required'));
  }
  const nextSubject = args.subject !== undefined ? args.subject : msg.subject;
  const nextHash = computeOutreachBodyHash(nextSubject, nextBody);
  const now = new Date();

  await db
    .update(outreachMessages)
    .set({
      subject: nextSubject,
      body: nextBody,
      bodyHash: nextHash,
      status: 'approved',
      approvedBy: args.userId,
      approvedAt: now,
    })
    .where(eq(outreachMessages.id, msg.id));

  await db.insert(auditLog).values({
    orgId: args.orgId,
    actorType: 'user',
    actorId: args.userId,
    action: 'outreach.edited_approved',
    entity: 'outreach_message',
    details: { messageId: msg.id },
  });
  await emitAgentEvent({
    orgId: args.orgId,
    type: 'approval',
    message: `Edited & approved outreach message ${msg.id}`,
    data: { messageId: msg.id },
  });

  return ok({ id: msg.id, status: 'approved', bodyHash: nextHash });
}

export async function editOutreachDraftBody(args: {
  orgId: string;
  messageId: string;
  userId: string;
  subject?: string | null;
  body: string;
}): Promise<Result<{ id: string; status: OutreachMessageStatus; bodyHash: string }, AppError>> {
  const db = getDb();
  const [msg] = await db
    .select()
    .from(outreachMessages)
    .where(and(eq(outreachMessages.id, args.messageId), eq(outreachMessages.orgId, args.orgId)))
    .limit(1);

  if (!msg) {
    return err(new AppError('NOT_FOUND', 'Outreach message not found'));
  }

  const nextSubject = args.subject !== undefined ? args.subject : msg.subject;
  const nextBody = args.body.trim();
  const nextHash = computeOutreachBodyHash(nextSubject, nextBody);

  await db
    .update(outreachMessages)
    .set({
      subject: nextSubject,
      body: nextBody,
      bodyHash: nextHash,
      status: 'needs_review',
      approvedBy: null,
      approvedAt: null,
    })
    .where(eq(outreachMessages.id, msg.id));

  return ok({ id: msg.id, status: 'needs_review', bodyHash: nextHash });
}

export async function assertMessageApprovedForDispatch(orgId: string, messageId: string) {
  const db = getDb();
  const [msg] = await db
    .select()
    .from(outreachMessages)
    .where(and(eq(outreachMessages.id, messageId), eq(outreachMessages.orgId, orgId)))
    .limit(1);

  if (!msg) {
    return err(new AppError('NOT_FOUND', 'Outreach message not found'));
  }

  const expectedHash = computeOutreachBodyHash(msg.subject, msg.body);
  if (
    msg.status !== 'approved' ||
    !msg.approvedBy ||
    !msg.approvedAt ||
    msg.bodyHash !== expectedHash
  ) {
    return err(
      new AppError('FORBIDDEN', 'Message is not approved or was modified after approval'),
    );
  }

  return ok(msg);
}
