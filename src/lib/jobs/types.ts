import type { AppError } from '@/lib/errors';
import type { Result } from '@/lib/result';

export const STEP_TIME_BUDGET_MS = 45_000 as const;

export interface JobStepContext {
  jobId: string;
  orgId: string;
  params: Record<string, unknown>;
  cursor: Record<string, unknown>;
  progress: number;
  total: number | null;
  deadlineMs: number;
}

export interface JobStepOutcome {
  done: boolean;
  cursor: Record<string, unknown>;
  progress: number;
  total?: number | null;
}

export type JobStepHandler = (ctx: JobStepContext) => Promise<Result<JobStepOutcome, AppError>>;

export interface JobRecord {
  id: string;
  orgId: string;
  type: string;
  status: string;
  params: Record<string, unknown>;
  cursor: Record<string, unknown>;
  progress: number;
  total: number | null;
  error: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}
