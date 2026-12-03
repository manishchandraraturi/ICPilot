import { ok } from '@/lib/result';
import type { JobStepHandler } from './types';

const handlers = new Map<string, JobStepHandler>();

export function registerJobHandler(type: string, handler: JobStepHandler): void {
  handlers.set(type, handler);
}

export function getJobHandler(type: string): JobStepHandler | undefined {
  return handlers.get(type);
}

registerJobHandler('noop_demo', async (ctx) => {
  const total = ctx.total ?? 1;
  const nextIndex = typeof ctx.cursor.nextIndex === 'number' ? ctx.cursor.nextIndex : 0;
  const nextProgress = Math.min(total, nextIndex + 1);
  const done = nextProgress >= total;
  return ok({
    done,
    cursor: { nextIndex: nextProgress },
    progress: nextProgress,
    total,
  });
});
