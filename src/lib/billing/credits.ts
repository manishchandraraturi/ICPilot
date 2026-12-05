import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { costLedger } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

export const CREDIT_COSTS = {
  enrich: 5,
  outreach_send: 1,
  graph_query: 0.1,
} as const;

export type CreditKind = keyof typeof CREDIT_COSTS;

const INITIAL_ORG_CREDITS = 100;

export async function getOrgCreditBalance(orgId: string): Promise<Result<number, AppError>> {
  const db = getDb();
  const [agg] = await db
    .select({
      spent: sql<number>`coalesce(sum(${costLedger.credits}), 0)`,
    })
    .from(costLedger)
    .where(eq(costLedger.orgId, orgId));

  const balance = Math.max(0, INITIAL_ORG_CREDITS - Number(agg?.spent ?? 0));
  return ok(balance);
}

export async function assertCredits(
  orgId: string,
  kind: CreditKind,
  units = 1,
): Promise<Result<{ balance: number; required: number }, AppError>> {
  const balRes = await getOrgCreditBalance(orgId);
  if (!balRes.ok) return err(balRes.error);

  const required = CREDIT_COSTS[kind] * units;
  if (balRes.value < required) {
    return err(
      new AppError(
        'CREDITS_EXHAUSTED',
        `Insufficient credits: need ${required}, have ${balRes.value}`,
      ),
    );
  }

  return ok({ balance: balRes.value, required });
}

export async function debitCreditsForLead(args: {
  orgId: string;
  leadId: string;
  kind: 'enrich' | 'outreach_send';
  credits: number;
  usdEquiv?: number;
}): Promise<Result<{ newBalance: number }, AppError>> {
  const db = getDb();
  await db.insert(costLedger).values({
    orgId: args.orgId,
    kind: args.kind,
    credits: String(args.credits),
    leadId: args.leadId,
    usdEquiv: (args.usdEquiv ?? args.credits * 0.01).toFixed(4),
  });

  const balRes = await getOrgCreditBalance(args.orgId);
  return ok({ newBalance: balRes.ok ? balRes.value : 0 });
}
