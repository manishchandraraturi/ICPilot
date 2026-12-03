import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { providerQuota } from '@/lib/db/schema/infra-billing-agents';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

export const DEFAULT_PROVIDER_MONTHLY_LIMITS: Record<string, number> = {
  tavily: 1000,
  serper: 2500,
  hunter: 50,
  apollo: 50,
  clearbit: 50,
  prospeo: 75,
  llm: 10000,
};

export const QUOTA_SOFT_STOP_RATIO = 0.9 as const;

export function getCurrentQuotaPeriod(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function isQuotaExceeded(
  used: number,
  limit: number,
  ratio: number = QUOTA_SOFT_STOP_RATIO,
): boolean {
  return limit <= 0 || used / limit >= ratio;
}

export async function checkAndConsumeQuota(args: {
  orgId: string;
  provider: string;
  units?: number;
  limitOverride?: number;
}): Promise<Result<{ used: number; limit: number; remaining: number; period: string }, AppError>> {
  const units = args.units ?? 1;
  const period = getCurrentQuotaPeriod();
  const defaultLimit =
    args.limitOverride ?? DEFAULT_PROVIDER_MONTHLY_LIMITS[args.provider] ?? 1000;
  const db = getDb();

  return db.transaction(async (tx) => {
    await tx
      .insert(providerQuota)
      .values({
        orgId: args.orgId,
        provider: args.provider,
        period,
        used: 0,
        limit_: defaultLimit,
      })
      .onConflictDoNothing();

    const rows = await tx
      .select()
      .from(providerQuota)
      .where(
        and(
          eq(providerQuota.orgId, args.orgId),
          eq(providerQuota.provider, args.provider),
          eq(providerQuota.period, period),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      return err(new AppError('INTERNAL', 'Failed to initialize provider quota row'));
    }

    const softCap = Math.floor(row.limit_ * QUOTA_SOFT_STOP_RATIO);
    if (isQuotaExceeded(row.used, row.limit_) || row.used + units > softCap) {
      return err(
        new AppError(
          'RATE_LIMITED',
          `Monthly free-tier quota threshold (90%) reached for ${args.provider}`,
        ),
      );
    }

    const newUsed = row.used + units;
    await tx
      .update(providerQuota)
      .set({ used: newUsed })
      .where(
        and(
          eq(providerQuota.orgId, args.orgId),
          eq(providerQuota.provider, args.provider),
          eq(providerQuota.period, period),
        ),
      );

    return ok({
      used: newUsed,
      limit: row.limit_,
      remaining: Math.max(0, softCap - newUsed),
      period,
    });
  });
}

export async function getQuotaSummary(orgId: string, period: string = getCurrentQuotaPeriod()) {
  const db = getDb();
  return db
    .select()
    .from(providerQuota)
    .where(and(eq(providerQuota.orgId, orgId), eq(providerQuota.period, period)));
}
