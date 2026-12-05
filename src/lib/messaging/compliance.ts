import { createHmac, timingSafeEqual } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { suppressionList } from '@/lib/db/schema';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import type { DispatchMode } from './types';

function resolveUnsubscribeSecret(secret?: string): string {
  return secret ?? getServerEnv().UNSUBSCRIBE_SECRET ?? 'icpilot-dev-unsubscribe-secret';
}

export function signUnsubscribeToken(
  payload: { orgId: string; email: string },
  secret?: string,
): string {
  const b64 = Buffer.from(
    JSON.stringify({ orgId: payload.orgId, email: payload.email.trim().toLowerCase() }),
    'utf8',
  ).toString('base64url');
  const sig = createHmac('sha256', resolveUnsubscribeSecret(secret)).update(b64).digest('hex');
  return `${b64}.${sig}`;
}

export function verifyUnsubscribeToken(
  token: string,
  secret?: string,
): Result<{ orgId: string; email: string }, AppError> {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return err(new AppError('VALIDATION', 'Invalid unsubscribe token format'));
  }
  const [b64, sigHex] = parts;
  if (!b64 || !sigHex) {
    return err(new AppError('VALIDATION', 'Invalid unsubscribe token'));
  }
  const expectedHex = createHmac('sha256', resolveUnsubscribeSecret(secret))
    .update(b64)
    .digest('hex');
  const a = Buffer.from(sigHex, 'utf8');
  const b = Buffer.from(expectedHex, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return err(new AppError('UNAUTHENTICATED', 'Invalid unsubscribe token signature'));
  }
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as {
      orgId?: string;
      email?: string;
    };
    if (!parsed.orgId || !parsed.email) {
      return err(new AppError('VALIDATION', 'Incomplete unsubscribe token payload'));
    }
    return ok({ orgId: parsed.orgId, email: parsed.email.trim().toLowerCase() });
  } catch {
    return err(new AppError('VALIDATION', 'Malformed unsubscribe token payload'));
  }
}

export function appendComplianceFooter(args: {
  body: string;
  physicalAddress?: string | null;
  unsubscribeUrl: string;
}): { text: string; headers: Record<string, string> } {
  const addr =
    args.physicalAddress?.trim() || 'ICPilot Inc., 548 Market St, San Francisco, CA 94104';
  return {
    text: `${args.body.trim()}\n\n---\n${addr}\nUnsubscribe: ${args.unsubscribeUrl}`,
    headers: {
      'List-Unsubscribe': `<${args.unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

export function validateRecipientForDispatchMode(args: {
  mode: DispatchMode;
  recipientEmail: string;
  isDemoLead: boolean;
  sandboxAllowlist?: ReadonlyArray<string>;
}): Result<true, AppError> {
  if (args.isDemoLead && args.mode !== 'dry_run') {
    return err(new AppError('FORBIDDEN', 'Demo leads cannot be sent in sandbox or live mode'));
  }
  if (args.mode === 'sandbox') {
    const allowed = (args.sandboxAllowlist ?? []).map((e) => e.trim().toLowerCase());
    if (!allowed.includes(args.recipientEmail.trim().toLowerCase())) {
      return err(new AppError('FORBIDDEN', 'Recipient is not in SANDBOX_ALLOWED_RECIPIENTS'));
    }
  }
  return ok(true);
}

export function checkOutboundSendRateLimits(args: {
  dailySentCount: number;
  dailyCap?: number;
}): Result<true, AppError> {
  const cap = args.dailyCap ?? 50;
  if (args.dailySentCount >= cap) {
    return err(new AppError('RATE_LIMITED', `Daily outbound send cap (${cap}) reached`));
  }
  return ok(true);
}

export async function isRecipientSuppressed(orgId: string, email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const db = getDb();
  const rows = await db
    .select({ email: suppressionList.email })
    .from(suppressionList)
    .where(and(eq(suppressionList.orgId, orgId), eq(suppressionList.email, normalized)))
    .limit(1);
  return rows.length > 0;
}

export async function suppressRecipient(args: {
  orgId: string;
  email: string;
  reason: string;
}): Promise<void> {
  const normalized = args.email.trim().toLowerCase();
  if (!normalized) return;
  const db = getDb();
  const exists = await isRecipientSuppressed(args.orgId, normalized);
  if (exists) return;
  await db.insert(suppressionList).values({
    orgId: args.orgId,
    email: normalized,
    reason: args.reason,
  });
}
