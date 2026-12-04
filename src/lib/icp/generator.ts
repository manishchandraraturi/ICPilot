import { and, desc, eq, max } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { icpVersions } from '@/lib/db/schema/intake-icp';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import {
  ICP_GENERATION_MIN_COMPLETENESS,
  getOrCreateActiveIntake,
  listIntakeMessages,
} from '@/lib/intake';
import { createLlmClient, type LlmClient } from '@/lib/llm';
import { err, ok, type Result } from '@/lib/result';
import { computeIcpFieldConfidence } from './confidence';
import { OFFICIAL_NAICS_CODES } from './naics';
import {
  icpFieldsSchema,
  icpRawOutputSchema,
  type IcpFields,
  type IcpVersionRecord,
} from './schema';
import { OFFICIAL_SIC_CODES } from './sic';

function toIcpVersionRecord(row: typeof icpVersions.$inferSelect): IcpVersionRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    productId: row.productId,
    version: row.version,
    status: row.status as 'draft' | 'approved' | 'archived',
    fields: row.fields as IcpFields,
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
  };
}

function scoreFieldList<T extends { value: unknown; rationale: string; specificity: 'concrete' | 'broad' | 'vague'; evidence: Array<{ kind: 'intake' | 'source'; ref: string; quote: string }> }>(
  items: T[],
  corpusTexts: string[],
) {
  return items.map((item) => ({
    value: item.value,
    confidence: computeIcpFieldConfidence({
      evidence: item.evidence,
      corpusTexts,
      specificity: item.specificity,
    }),
    rationale: item.rationale,
    evidence: item.evidence,
  }));
}

export async function generateIcpVersion(args: {
  orgId: string;
  productId?: string;
  llmClient?: LlmClient;
}): Promise<Result<IcpVersionRecord, AppError>> {
  const intakeRes = await getOrCreateActiveIntake(args.orgId);
  if (!intakeRes.ok) return intakeRes;

  const activeIntake = intakeRes.value;
  if (activeIntake.completeness < ICP_GENERATION_MIN_COMPLETENESS) {
    return err(
      new AppError(
        'VALIDATION',
        'Product intake completeness must be at least 70% before generating an ICP',
      ),
    );
  }

  const msgRes = await listIntakeMessages(args.orgId, activeIntake.intakeId);
  const messageTexts = msgRes.ok ? msgRes.value.map((m) => m.content) : [];
  const corpusTexts = [JSON.stringify(activeIntake.data), ...messageTexts];

  const naicsList = OFFICIAL_NAICS_CODES.map((n) => `${n.code}:${n.title}`).join('; ');
  const sicList = OFFICIAL_SIC_CODES.map((s) => `${s.code}:${s.title}`).join('; ');

  const llm = args.llmClient ?? createLlmClient();
  const llmRes = await llm.generateObject({
    system: [
      'You are an expert B2B ICP strategist.',
      'Generate structured ICP fields from the product intake.',
      'Select ONLY official naics_code and sic_code values from the provided lists.',
      'Cite verbatim quotes from the intake JSON or messages in evidence[].',
      'Do NOT output confidence numbers.',
    ].join(' '),
    prompt: `Intake:\n${JSON.stringify(activeIntake.data)}\n\nAllowed NAICS: ${naicsList}\nAllowed SIC: ${sicList}`,
    schema: icpRawOutputSchema,
    telemetry: {
      orgId: args.orgId,
      runId: activeIntake.intakeId,
      operation: 'icp_generation',
    },
  });

  if (!llmRes.ok) return err(llmRes.error);

  const raw = llmRes.value;
  const scored: IcpFields = {
    industries: scoreFieldList(raw.industries, corpusTexts) as IcpFields['industries'],
    headcount_tiers: scoreFieldList(raw.headcount_tiers, corpusTexts) as IcpFields['headcount_tiers'],
    revenue_bands: scoreFieldList(raw.revenue_bands, corpusTexts) as IcpFields['revenue_bands'],
    personas: scoreFieldList(raw.personas, corpusTexts) as IcpFields['personas'],
    trigger_events: scoreFieldList(raw.trigger_events, corpusTexts) as IcpFields['trigger_events'],
    geography: scoreFieldList(raw.geography, corpusTexts) as IcpFields['geography'],
  };

  const validated = icpFieldsSchema.safeParse(scored);
  if (!validated.success) {
    return err(
      new AppError('VALIDATION', 'Generated ICP failed schema validation', {
        details: { issues: validated.error.issues.map((i) => i.message) },
      }),
    );
  }

  const targetProductId = args.productId ?? activeIntake.productId;
  const db = getDb();

  const [maxRow] = await db
    .select({ maxVer: max(icpVersions.version) })
    .from(icpVersions)
    .where(and(eq(icpVersions.orgId, args.orgId), eq(icpVersions.productId, targetProductId)));

  const nextVersion = (maxRow?.maxVer ?? 0) + 1;
  const [inserted] = await db
    .insert(icpVersions)
    .values({
      orgId: args.orgId,
      productId: targetProductId,
      version: nextVersion,
      status: 'draft',
      fields: validated.data,
    })
    .returning();

  if (!inserted) {
    return err(new AppError('INTERNAL', 'Failed to persist ICP version'));
  }

  await emitAgentEvent({
    orgId: args.orgId,
    runId: activeIntake.intakeId,
    type: 'reason',
    message: `Generated ICP v${nextVersion} (draft)`,
    data: { productId: targetProductId, version: nextVersion },
  });
  await emitAgentEvent({
    orgId: args.orgId,
    runId: activeIntake.intakeId,
    type: 'validate',
    message: `Validated ${validated.data.industries.length} NAICS/SIC industries and deterministic confidence scores`,
    data: { version: nextVersion },
  });

  return ok(toIcpVersionRecord(inserted));
}

export async function listIcpVersions(
  orgId: string,
  productId?: string,
): Promise<Result<IcpVersionRecord[], AppError>> {
  const db = getDb();
  const conditions = [eq(icpVersions.orgId, orgId)];
  if (productId) conditions.push(eq(icpVersions.productId, productId));

  const rows = await db
    .select()
    .from(icpVersions)
    .where(and(...conditions))
    .orderBy(desc(icpVersions.version));

  return ok(rows.map(toIcpVersionRecord));
}
