import { and, eq, max } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { icpVersions } from '@/lib/db/schema/intake-icp';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { getOrCreateActiveIntake, listIntakeMessages } from '@/lib/intake';
import { err, ok, type Result } from '@/lib/result';
import { computeIcpFieldConfidence, type IcpEvidenceItem } from './confidence';
import { icpFieldsSchema, type IcpFields, type IcpVersionRecord } from './schema';

function recomputeDimension<T extends { value: unknown; confidence: number; rationale: string; evidence: IcpEvidenceItem[] }>(
  items: T[],
  corpusTexts: string[],
  userConfirmed: boolean,
): T[] {
  return items.map((item) => ({
    ...item,
    confidence: computeIcpFieldConfidence({
      evidence: item.evidence,
      corpusTexts,
      specificity: 'concrete',
      userConfirmed,
    }),
  }));
}

export async function updateIcpVersionAsNewVersion(args: {
  orgId: string;
  icpVersionId: string;
  fields: IcpFields;
  editedPaths?: string[];
}): Promise<Result<IcpVersionRecord, AppError>> {
  const parsed = icpFieldsSchema.safeParse(args.fields);
  if (!parsed.success) {
    return err(
      new AppError('VALIDATION', 'Invalid ICP fields', {
        details: { issues: parsed.error.issues.map((i) => i.message) },
      }),
    );
  }

  const db = getDb();
  const [base] = await db
    .select()
    .from(icpVersions)
    .where(and(eq(icpVersions.id, args.icpVersionId), eq(icpVersions.orgId, args.orgId)))
    .limit(1);

  if (!base) {
    return err(new AppError('NOT_FOUND', 'ICP version not found'));
  }

  const intakeRes = await getOrCreateActiveIntake(args.orgId);
  const msgRes = intakeRes.ok
    ? await listIntakeMessages(args.orgId, intakeRes.value.intakeId)
    : null;
  const corpusTexts = [
    intakeRes.ok ? JSON.stringify(intakeRes.value.data) : '',
    ...(msgRes && msgRes.ok ? msgRes.value.map((m) => m.content) : []),
  ].filter(Boolean);

  const edited = new Set(args.editedPaths ?? []);
  const f = parsed.data;
  const recomputed: IcpFields = {
    industries: recomputeDimension(f.industries, corpusTexts, edited.has('industries')),
    headcount_tiers: recomputeDimension(
      f.headcount_tiers,
      corpusTexts,
      edited.has('headcount_tiers'),
    ),
    revenue_bands: recomputeDimension(f.revenue_bands, corpusTexts, edited.has('revenue_bands')),
    personas: recomputeDimension(f.personas, corpusTexts, edited.has('personas')),
    trigger_events: recomputeDimension(f.trigger_events, corpusTexts, edited.has('trigger_events')),
    geography: recomputeDimension(f.geography, corpusTexts, edited.has('geography')),
  };

  const [maxRow] = await db
    .select({ maxVer: max(icpVersions.version) })
    .from(icpVersions)
    .where(and(eq(icpVersions.orgId, args.orgId), eq(icpVersions.productId, base.productId)));

  const nextVersion = (maxRow?.maxVer ?? base.version) + 1;
  const [inserted] = await db
    .insert(icpVersions)
    .values({
      orgId: args.orgId,
      productId: base.productId,
      version: nextVersion,
      status: 'draft',
      fields: recomputed,
    })
    .returning();

  if (!inserted) {
    return err(new AppError('INTERNAL', 'Failed to save new ICP version'));
  }

  await emitAgentEvent({
    orgId: args.orgId,
    type: 'reason',
    message: `ICP v${nextVersion} saved from v${base.version}`,
    data: { productId: base.productId, version: nextVersion },
  });

  return ok({
    id: inserted.id,
    orgId: inserted.orgId,
    productId: inserted.productId,
    version: inserted.version,
    status: inserted.status as 'draft' | 'approved' | 'archived',
    fields: inserted.fields as IcpFields,
    approvedAt: inserted.approvedAt ? inserted.approvedAt.toISOString() : null,
    createdAt: (inserted.createdAt ?? new Date()).toISOString(),
  });
}
