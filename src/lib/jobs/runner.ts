import { and, asc, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { jobs } from '@/lib/db/schema/infra-billing-agents';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import { getJobHandler } from './registry';
import { STEP_TIME_BUDGET_MS, type JobRecord } from './types';

function toJobRecord(row: typeof jobs.$inferSelect): JobRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    type: row.type,
    status: row.status,
    params: (row.params ?? {}) as Record<string, unknown>,
    cursor: (row.cursor ?? {}) as Record<string, unknown>,
    progress: row.progress,
    total: row.total,
    error: row.error,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function createJob(args: {
  orgId: string;
  type: string;
  params?: Record<string, unknown>;
  total?: number | null;
}): Promise<Result<JobRecord, AppError>> {
  const db = getDb();
  const rows = await db
    .insert(jobs)
    .values({
      orgId: args.orgId,
      type: args.type,
      status: 'queued',
      params: args.params ?? {},
      cursor: {},
      progress: 0,
      total: args.total ?? null,
    })
    .returning();

  const row = rows[0];
  if (!row) {
    return err(new AppError('INTERNAL', 'Failed to create job'));
  }
  return ok(toJobRecord(row));
}

export async function getJob(orgId: string, jobId: string): Promise<Result<JobRecord, AppError>> {
  const db = getDb();
  const rows = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return err(new AppError('NOT_FOUND', `Job ${jobId} not found`));
  }
  return ok(toJobRecord(row));
}

export async function runJobStep(args: {
  orgId: string;
  jobId: string;
  stepBudgetMs?: number;
}): Promise<Result<{ job: JobRecord; done: boolean; progress: number }, AppError>> {
  const existing = await getJob(args.orgId, args.jobId);
  if (!existing.ok) return existing;

  const job = existing.value;
  if (job.status === 'done' || job.status === 'cancelled') {
    return ok({ job, done: job.status === 'done', progress: job.progress });
  }

  const handler = getJobHandler(job.type);
  if (!handler) {
    return err(new AppError('VALIDATION', `Unknown job type: ${job.type}`));
  }

  const db = getDb();
  await db
    .update(jobs)
    .set({ status: 'running', updatedAt: new Date() })
    .where(and(eq(jobs.id, job.id), eq(jobs.orgId, job.orgId)));

  const outcome = await handler({
    jobId: job.id,
    orgId: job.orgId,
    params: job.params,
    cursor: job.cursor,
    progress: job.progress,
    total: job.total,
    deadlineMs: Date.now() + (args.stepBudgetMs ?? STEP_TIME_BUDGET_MS),
  });

  if (!outcome.ok) {
    await db
      .update(jobs)
      .set({ status: 'failed', error: outcome.error.message, updatedAt: new Date() })
      .where(and(eq(jobs.id, job.id), eq(jobs.orgId, job.orgId)));
    return err(outcome.error);
  }

  const nextStatus = outcome.value.done ? 'done' : 'running';
  const nextTotal = outcome.value.total !== undefined ? outcome.value.total : job.total;
  const updatedRows = await db
    .update(jobs)
    .set({
      cursor: outcome.value.cursor,
      progress: outcome.value.progress,
      total: nextTotal,
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(and(eq(jobs.id, job.id), eq(jobs.orgId, job.orgId)))
    .returning();

  const updated = updatedRows[0] ? toJobRecord(updatedRows[0]) : job;
  return ok({ job: updated, done: outcome.value.done, progress: updated.progress });
}

export async function tickPendingJobs(
  maxJobs = 5,
): Promise<Result<{ processed: number; completed: number; failed: number }, AppError>> {
  const db = getDb();
  const pending = await db
    .select()
    .from(jobs)
    .where(inArray(jobs.status, ['queued', 'running']))
    .orderBy(asc(jobs.updatedAt))
    .limit(maxJobs);

  let processed = 0;
  let completed = 0;
  let failed = 0;

  for (const row of pending) {
    processed++;
    const res = await runJobStep({ orgId: row.orgId, jobId: row.id });
    if (!res.ok) {
      failed++;
    } else if (res.value.done) {
      completed++;
    }
  }

  return ok({ processed, completed, failed });
}
