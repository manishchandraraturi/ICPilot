import { and, asc, eq, gt } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { agentEvents } from '@/lib/db/schema/infra-billing-agents';
import { AppError } from '@/lib/errors';
import { sanitizeForLog } from '@/lib/logger';
import { err, ok, type Result } from '@/lib/result';
import type { AgentEventRecord, AgentEventType } from './types';

function toAgentEventRecord(row: typeof agentEvents.$inferSelect): AgentEventRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    runId: row.runId,
    ts: row.ts.toISOString(),
    type: row.type as AgentEventType,
    message: row.message,
    data: (row.data ?? {}) as Record<string, unknown>,
  };
}

export async function emitAgentEvent(args: {
  orgId: string;
  runId?: string | null;
  type: AgentEventType;
  message: string;
  data?: Record<string, unknown>;
}): Promise<Result<AgentEventRecord, AppError>> {
  try {
    const db = getDb();
    const sanitizedData = (sanitizeForLog(args.data ?? {}) ?? {}) as Record<string, unknown>;
    const rows = await db
      .insert(agentEvents)
      .values({
        orgId: args.orgId,
        runId: args.runId ?? null,
        type: args.type,
        message: args.message,
        data: sanitizedData,
      })
      .returning();

    const row = rows[0];
    if (!row) {
      return err(new AppError('INTERNAL', 'Failed to insert agent event'));
    }
    return ok(toAgentEventRecord(row));
  } catch (error) {
    return err(
      new AppError('INTERNAL', 'Failed to emit agent event', {
        cause: error,
      }),
    );
  }
}

export async function listAgentEvents(args: {
  orgId: string;
  runId?: string;
  afterId?: number;
  limit?: number;
}): Promise<Result<AgentEventRecord[], AppError>> {
  try {
    const db = getDb();
    const conditions = [eq(agentEvents.orgId, args.orgId)];
    if (args.runId) {
      conditions.push(eq(agentEvents.runId, args.runId));
    }
    if (args.afterId !== undefined) {
      conditions.push(gt(agentEvents.id, args.afterId));
    }
    const cappedLimit = Math.min(200, Math.max(1, args.limit ?? 100));
    const rows = await db
      .select()
      .from(agentEvents)
      .where(and(...conditions))
      .orderBy(asc(agentEvents.id))
      .limit(cappedLimit);

    return ok(rows.map(toAgentEventRecord));
  } catch (error) {
    return err(
      new AppError('INTERNAL', 'Failed to list agent events', {
        cause: error,
      }),
    );
  }
}
