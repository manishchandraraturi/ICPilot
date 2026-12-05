import { AppError } from '@/lib/errors';
import { getOrCreateActiveIntake } from '@/lib/intake/service';
import { createJob, runJobStep } from '@/lib/jobs';
import { err, ok, type Result } from '@/lib/result';
import { COMPETITORS_JOB_TYPE } from './job-handler';

export interface StartCompetitorRunParams {
  maxQueries?: number;
  maxPages?: number;
}

/**
 * Validates that the org has basic product intake, then creates and starts
 * a resumable 'competitors' job (architecture.md §6 & §10).
 */
export async function startCompetitorRun(args: {
  orgId: string;
  params?: StartCompetitorRunParams;
}): Promise<
  Result<{ jobId: string; done: boolean; progress: number; total: number | null }, AppError>
> {
  const intakeRes = await getOrCreateActiveIntake(args.orgId);
  if (!intakeRes.ok) return err(intakeRes.error);

  const data = intakeRes.value.data;
  const hasBasicIntake =
    Boolean(data.product_name?.trim()) ||
    Boolean(data.one_liner?.trim()) ||
    data.features.length > 0;

  if (!hasBasicIntake) {
    return err(
      new AppError('VALIDATION', 'Complete basic product intake before running competitor discovery'),
    );
  }

  const jobRes = await createJob({
    orgId: args.orgId,
    type: COMPETITORS_JOB_TYPE,
    params: {
      maxQueries: args.params?.maxQueries ?? 4,
      maxPages: args.params?.maxPages ?? 12,
    },
  });
  if (!jobRes.ok) return err(jobRes.error);

  const stepRes = await runJobStep({ orgId: args.orgId, jobId: jobRes.value.id });
  if (!stepRes.ok) return err(stepRes.error);

  return ok({
    jobId: jobRes.value.id,
    done: stepRes.value.done,
    progress: stepRes.value.progress,
    total: stepRes.value.job.total,
  });
}
