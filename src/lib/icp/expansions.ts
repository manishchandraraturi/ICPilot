import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/lib/db/client';
import { expansionSegments, icpVersions, sources } from '@/lib/db/schema/intake-icp';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { getOrCreateActiveIntake } from '@/lib/intake';
import { createLlmClient, type LlmClient } from '@/lib/llm';
import { err, ok, type Result } from '@/lib/result';
import { computeIcpFieldConfidence } from './confidence';
import { icpEvidenceSchema } from './schema';

export const expansionKindSchema = z.enum(['adjacent', 'emerging_vertical', 'non_obvious']);
export type ExpansionKind = z.infer<typeof expansionKindSchema>;

export const expansionDecisionSchema = z
  .object({
    action: z.enum(['accept', 'adjust', 'dismiss']),
    patch: z
      .object({
        segment: z.string().trim().min(1).optional(),
        kind: expansionKindSchema.optional(),
        reasoning: z.string().trim().min(1).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const expansionLlmOutputSchema = z
  .object({
    expansions: z
      .array(
        z
          .object({
            segment: z.string().trim().min(1),
            kind: expansionKindSchema,
            reasoning: z.string().trim().min(1),
            specificity: z.enum(['concrete', 'broad', 'vague']),
            evidence: z.array(icpEvidenceSchema).default([]),
            candidate_source_ids: z.array(z.string()).default([]),
          })
          .strict(),
      )
      .min(3),
  })
  .strict();

export interface ExpansionSegmentRecord {
  id: string;
  orgId: string;
  icpVersionId: string;
  segment: string;
  kind: ExpansionKind;
  reasoning: string;
  evidenceSourceIds: string[];
  confidence: number;
  status: 'suggested' | 'accepted' | 'adjusted' | 'dismissed';
  adjustedValue: Record<string, unknown> | null;
  decidedBy: string | null;
  decidedAt: string | null;
}

function toExpansionRecord(row: typeof expansionSegments.$inferSelect): ExpansionSegmentRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    icpVersionId: row.icpVersionId,
    segment: row.segment,
    kind: row.kind as ExpansionKind,
    reasoning: row.reasoning,
    evidenceSourceIds: row.evidenceSourceIds ?? [],
    confidence: Number(row.confidence),
    status: row.status as 'suggested' | 'accepted' | 'adjusted' | 'dismissed',
    adjustedValue: (row.adjustedValue as Record<string, unknown> | null) ?? null,
    decidedBy: row.decidedBy ?? null,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
  };
}

export function filterAcceptedExpansions(
  segments: ExpansionSegmentRecord[],
): ExpansionSegmentRecord[] {
  return segments.filter((s) => s.status === 'accepted' || s.status === 'adjusted');
}

export async function listExpansionSegments(
  orgId: string,
  icpVersionId: string,
): Promise<Result<ExpansionSegmentRecord[], AppError>> {
  const db = getDb();
  const rows = await db
    .select()
    .from(expansionSegments)
    .where(
      and(
        eq(expansionSegments.orgId, orgId),
        eq(expansionSegments.icpVersionId, icpVersionId),
      ),
    );
  return ok(rows.map(toExpansionRecord));
}

export async function getAcceptedExpansionsForIcp(
  orgId: string,
  icpVersionId: string,
): Promise<Result<ExpansionSegmentRecord[], AppError>> {
  const res = await listExpansionSegments(orgId, icpVersionId);
  if (!res.ok) return res;
  return ok(filterAcceptedExpansions(res.value));
}

export async function generateExpansionSegments(args: {
  orgId: string;
  icpVersionId: string;
  llmClient?: LlmClient;
}): Promise<Result<ExpansionSegmentRecord[], AppError>> {
  const db = getDb();
  const [icpRow] = await db
    .select()
    .from(icpVersions)
    .where(and(eq(icpVersions.id, args.icpVersionId), eq(icpVersions.orgId, args.orgId)))
    .limit(1);

  if (!icpRow) {
    return err(new AppError('NOT_FOUND', 'ICP version not found'));
  }

  const intakeRes = await getOrCreateActiveIntake(args.orgId);
  const orgSources = await db
    .select({ id: sources.id, title: sources.title, text: sources.text })
    .from(sources)
    .where(and(eq(sources.orgId, args.orgId), eq(sources.isDemo, false)))
    .orderBy(desc(sources.fetchedAt))
    .limit(10);

  const validSourceIds = new Set(orgSources.map((s) => s.id));
  const corpusTexts = [
    intakeRes.ok ? JSON.stringify(intakeRes.value.data) : '',
    ...orgSources.map((s) => s.text),
  ].filter(Boolean);

  const llm = args.llmClient ?? createLlmClient();
  const llmRes = await llm.generateObject({
    system: [
      'You are an expert B2B GTM strategist.',
      'Suggest at least 3 ICP expansion segments across adjacent, emerging_vertical, and non_obvious.',
      'Ground every suggestion in the intake/reference customers or provided sources.',
    ].join(' '),
    prompt: `ICP Fields:\n${JSON.stringify(icpRow.fields)}\n\nIntake:\n${intakeRes.ok ? JSON.stringify(intakeRes.value.data) : '{}'}\n\nAvailable Sources:\n${JSON.stringify(orgSources.map((s) => ({ id: s.id, title: s.title })))}`,
    schema: expansionLlmOutputSchema,
    telemetry: {
      orgId: args.orgId,
      runId: args.icpVersionId,
      operation: 'icp_expansion_generation',
    },
  });

  if (!llmRes.ok) return err(llmRes.error);

  const suffix =
    orgSources.length === 0
      ? ' (Grounded in intake & reference customer profile; external web sources pending P6 discovery)'
      : '';

  const rowsToInsert = llmRes.value.expansions.map((exp) => {
    const filteredIds = exp.candidate_source_ids.filter((id) => validSourceIds.has(id));
    const confidence = computeIcpFieldConfidence({
      evidence: exp.evidence,
      corpusTexts,
      specificity: exp.specificity,
    });
    return {
      orgId: args.orgId,
      icpVersionId: args.icpVersionId,
      segment: exp.segment,
      kind: exp.kind,
      reasoning: `${exp.reasoning}${suffix}`,
      evidenceSourceIds: filteredIds,
      confidence: confidence.toFixed(2),
      status: 'suggested',
    };
  });

  const inserted = await db.insert(expansionSegments).values(rowsToInsert).returning();
  await emitAgentEvent({
    orgId: args.orgId,
    runId: args.icpVersionId,
    type: 'reason',
    message: `Generated ${inserted.length} ICP expansion suggestions`,
    data: { icpVersionId: args.icpVersionId, count: inserted.length },
  });

  return ok(inserted.map(toExpansionRecord));
}

export async function decideExpansionSegment(args: {
  orgId: string;
  expansionId: string;
  userId: string;
  action: 'accept' | 'adjust' | 'dismiss';
  patch?: { segment?: string; kind?: ExpansionKind; reasoning?: string };
}): Promise<Result<ExpansionSegmentRecord, AppError>> {
  if (
    args.action === 'adjust' &&
    (!args.patch ||
      (!args.patch.segment && !args.patch.kind && !args.patch.reasoning))
  ) {
    return err(
      new AppError('VALIDATION', 'Adjust action requires at least one updated field in patch'),
    );
  }

  const nextStatus =
    args.action === 'accept'
      ? 'accepted'
      : args.action === 'adjust'
        ? 'adjusted'
        : 'dismissed';

  const db = getDb();
  const [updated] = await db
    .update(expansionSegments)
    .set({
      status: nextStatus,
      adjustedValue: args.action === 'adjust' ? (args.patch ?? null) : null,
      decidedBy: args.userId,
      decidedAt: new Date(),
    })
    .where(and(eq(expansionSegments.id, args.expansionId), eq(expansionSegments.orgId, args.orgId)))
    .returning();

  if (!updated) {
    return err(new AppError('NOT_FOUND', 'Expansion segment not found'));
  }

  await emitAgentEvent({
    orgId: args.orgId,
    runId: updated.icpVersionId,
    type: 'validate',
    message: `Expansion segment "${updated.segment}" ${nextStatus}`,
    data: { expansionId: updated.id, status: nextStatus },
  });

  return ok(toExpansionRecord(updated));
}
