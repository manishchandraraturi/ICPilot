import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { costLedger, creditWallet, usageEvents } from '@/lib/db/schema/infra-billing-agents';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { logger } from '@/lib/logger';
import { err, ok, type Result } from '@/lib/result';

export const CREDIT_COSTS = {
  enrich: 5,
  send: 1,
  graph: 0.1,
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;
export type MeterEventName = 'leads_enriched' | 'outreach_sent' | 'graph_queries_evaluated';

export async function meter(
  orgId: string,
  event: MeterEventName,
  qty: number,
  props: Record<string, unknown> = {},
): Promise<void> {
  try {
    const db = getDb();
    await db.insert(usageEvents).values({
      orgId,
      eventName: event,
      quantity: String(qty),
      properties: props,
      synced: false,
    });
    await emitAgentEvent({
      orgId,
      type: 'meter',
      message: `${event}: ${qty}`,
      data: { event, qty, ...props },
    });
  } catch (error) {
    logger.warn(
      { orgId, event, err: error instanceof Error ? error.message : 'unknown' },
      'failed to record metering event',
    );
  }
}

export async function assertCredits(
  orgId: string,
  action: CreditAction,
  units = 1,
): Promise<Result<true, AppError>> {
  const required = Number((CREDIT_COSTS[action] * units).toFixed(2));
  const db = getDb();
  const rows = await db
    .select()
    .from(creditWallet)
    .where(eq(creditWallet.orgId, orgId))
    .limit(1);

  const wallet = rows[0];
  const balance = wallet ? Number(wallet.balance) : 0;
  if (!wallet || balance <= 0 || balance < required) {
    return err(
      new AppError(
        'CREDITS_EXHAUSTED',
        `Insufficient credits for ${action} (required: ${required})`,
      ),
    );
  }
  return ok(true);
}

export async function consumeCreditsAndLog(args: {
  orgId: string;
  leadId?: string;
  kind: CreditAction;
  units?: number;
  usdPerCredit?: number;
}): Promise<Result<{ newBalance: number; creditsCharged: number }, AppError>> {
  const units = args.units ?? 1;
  const creditsCharged = Number((CREDIT_COSTS[args.kind] * units).toFixed(2));
  const usdEquiv = Number((creditsCharged * (args.usdPerCredit ?? 0.01)).toFixed(4));
  const db = getDb();

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(creditWallet)
      .where(eq(creditWallet.orgId, args.orgId))
      .limit(1);

    const wallet = rows[0];
    const current = wallet ? Number(wallet.balance) : 0;
    if (!wallet || current <= 0 || current < creditsCharged) {
      return err(
        new AppError(
          'CREDITS_EXHAUSTED',
          `Insufficient credits for ${args.kind} (required: ${creditsCharged})`,
        ),
      );
    }

    const newBalance = Number((current - creditsCharged).toFixed(2));
    await tx
      .update(creditWallet)
      .set({ balance: newBalance.toFixed(2), updatedAt: new Date() })
      .where(eq(creditWallet.orgId, args.orgId));

    await tx.insert(costLedger).values({
      orgId: args.orgId,
      leadId: args.leadId ?? null,
      kind: args.kind,
      credits: creditsCharged.toFixed(2),
      usdEquiv: usdEquiv.toFixed(4),
    });

    return ok({ newBalance, creditsCharged });
  });
}
