import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { icpVersions } from '@/lib/db/schema/intake-icp';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import {
  getAcceptedExpansionsForIcp,
  type ExpansionSegmentRecord,
  type IcpFields,
  type IcpVersionRecord,
} from '@/lib/icp';
import { createLlmClient, type LlmClient } from '@/lib/llm';
import { err, ok, type Result } from '@/lib/result';
import {
  DEFAULT_DISCOVERY_BUDGET,
  queryPlanOutputSchema,
  type PlannedDiscoveryQuery,
} from './schema';

export async function planDiscoveryQueries(args: {
  orgId: string;
  runId?: string;
  icpVersionId: string;
  maxQueries?: number;
  llmClient?: LlmClient;
}): Promise<
  Result<
    {
      icpVersion: IcpVersionRecord;
      acceptedExpansions: ExpansionSegmentRecord[];
      queries: PlannedDiscoveryQuery[];
    },
    AppError
  >
> {
  const db = getDb();
  const [icpRow] = await db
    .select()
    .from(icpVersions)
    .where(and(eq(icpVersions.id, args.icpVersionId), eq(icpVersions.orgId, args.orgId)))
    .limit(1);

  if (!icpRow) {
    return err(new AppError('NOT_FOUND', 'ICP version not found'));
  }

  if (icpRow.status !== 'approved') {
    return err(
      new AppError(
        'VALIDATION',
        `ICP version v${icpRow.version} has status '${icpRow.status}'; approve an ICP version before running discovery`,
      ),
    );
  }

  const icpVersion: IcpVersionRecord = {
    id: icpRow.id,
    orgId: icpRow.orgId,
    productId: icpRow.productId,
    version: icpRow.version,
    status: icpRow.status as 'draft' | 'approved' | 'archived',
    fields: icpRow.fields as IcpFields,
    approvedAt: icpRow.approvedAt ? icpRow.approvedAt.toISOString() : null,
    createdAt: (icpRow.createdAt ?? new Date()).toISOString(),
  };

  const expRes = await getAcceptedExpansionsForIcp(args.orgId, args.icpVersionId);
  if (!expRes.ok) return expRes;
  const acceptedExpansions = expRes.value;

  const limit = Math.min(15, Math.max(1, args.maxQueries ?? DEFAULT_DISCOVERY_BUDGET.maxQueries));
  const llm = args.llmClient ?? createLlmClient();
  const llmRes = await llm.generateObject({
    system: [
      'You are an expert B2B outbound researcher.',
      `Generate up to ${limit} targeted web search queries to find real corporate accounts matching the approved ICP and accepted expansion segments.`,
      'Focus on public company websites, press releases, regulatory filings, and job postings.',
    ].join(' '),
    prompt: `Approved ICP Fields:\n${JSON.stringify(icpVersion.fields)}\n\nAccepted Expansion Segments:\n${JSON.stringify(acceptedExpansions.map((e) => ({ segment: e.segment, kind: e.kind, adjustedValue: e.adjustedValue })))}`,
    schema: queryPlanOutputSchema,
    telemetry: {
      orgId: args.orgId,
      runId: args.runId ?? args.icpVersionId,
      operation: 'discovery_query_plan',
    },
  });

  if (!llmRes.ok) return err(llmRes.error);

  const queries = llmRes.value.queries.slice(0, limit);
  await emitAgentEvent({
    orgId: args.orgId,
    runId: args.runId ?? args.icpVersionId,
    type: 'search',
    message: `Planned ${queries.length} discovery search queries for ICP v${icpVersion.version}`,
    data: { icpVersionId: icpVersion.id, queryCount: queries.length },
  });

  return ok({ icpVersion, acceptedExpansions, queries });
}
