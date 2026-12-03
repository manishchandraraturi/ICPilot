import { getDb } from '@/lib/db/client';
import { agentEvents, usageEvents } from '@/lib/db/schema/infra-billing-agents';
import { logger } from '@/lib/logger';
import { estimateLlmCostUsd } from './pricing';
import type { LlmProviderName, LlmTelemetryContext } from './types';

export interface LlmTelemetryRecord {
  context?: LlmTelemetryContext;
  provider: LlmProviderName;
  model: string;
  tokensIn: number;
  tokensOut: number;
  truncated: boolean;
  durationMs: number;
}

export async function recordLlmTelemetry(
  record: LlmTelemetryRecord,
  dbOverride?: ReturnType<typeof getDb>,
): Promise<void> {
  const costUsd = estimateLlmCostUsd(record.model, record.tokensIn, record.tokensOut);
  const totalTokens = Math.max(0, record.tokensIn) + Math.max(0, record.tokensOut);

  logger.info(
    {
      orgId: record.context?.orgId,
      runId: record.context?.runId,
      operation: record.context?.operation ?? 'llm.call',
      provider: record.provider,
      model: record.model,
      tokensIn: record.tokensIn,
      tokensOut: record.tokensOut,
      costUsd,
      truncated: record.truncated,
      durationMs: record.durationMs,
    },
    'llm call completed',
  );

  if (!record.context?.orgId) {
    return;
  }

  try {
    const db = dbOverride ?? getDb();
    await db.insert(usageEvents).values({
      orgId: record.context.orgId,
      eventName: 'llm_tokens',
      quantity: String(totalTokens),
      properties: {
        provider: record.provider,
        model: record.model,
        operation: record.context.operation,
        tokensIn: record.tokensIn,
        tokensOut: record.tokensOut,
        costUsd,
        truncated: record.truncated,
        durationMs: record.durationMs,
      },
    });

    if (record.context.runId) {
      await db.insert(agentEvents).values({
        orgId: record.context.orgId,
        runId: record.context.runId,
        type: 'reason',
        message: `${record.context.operation} (${record.provider}/${record.model})`,
        data: {
          kind: 'llm_usage',
          purpose: record.context.operation,
          provider: record.provider,
          model: record.model,
          tokensIn: record.tokensIn,
          tokensOut: record.tokensOut,
          costUsd,
          truncated: record.truncated,
          latencyMs: record.durationMs,
        },
      });
    }
  } catch (error) {
    logger.warn(
      { orgId: record.context.orgId, err: error instanceof Error ? error.message : 'unknown' },
      'failed to persist llm telemetry',
    );
  }
}
