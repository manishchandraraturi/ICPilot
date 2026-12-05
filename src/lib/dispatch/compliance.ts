import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { suppressionList } from '@/lib/db/schema';

export function appendCanSpamFooter(args: {
  body: string;
  physicalAddress?: string | null;
  unsubscribeUrl: string;
}): string {
  const addr = args.physicalAddress?.trim() || 'ICPilot Inc., 548 Market St, San Francisco, CA 94104';
  return `${args.body.trim()}\n\n---\n${addr}\nUnsubscribe: ${args.unsubscribeUrl}`;
}

export function buildListUnsubscribeHeaders(unsubscribeUrl: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${unsubscribeUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

export async function isEmailSuppressed(orgId: string, email: string): Promise<boolean> {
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

export async function addEmailToSuppression(args: {
  orgId: string;
  email: string;
  reason: string;
}): Promise<void> {
  const normalized = args.email.trim().toLowerCase();
  if (!normalized) return;
  const db = getDb();
  const existing = await isEmailSuppressed(args.orgId, normalized);
  if (existing) return;

  await db.insert(suppressionList).values({
    orgId: args.orgId,
    email: normalized,
    reason: args.reason,
  });
}
