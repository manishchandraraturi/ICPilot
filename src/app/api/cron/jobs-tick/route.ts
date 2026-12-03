import { timingSafeEqual } from 'node:crypto';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { tickPendingJobs } from '@/lib/jobs';

export const maxDuration = 60;

function isAuthorizedCron(header: string | null, secret: string): boolean {
  if (!header) return false;
  const expected = Buffer.from(`Bearer ${secret}`, 'utf8');
  const actual = Buffer.from(header, 'utf8');
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export async function GET(req: Request) {
  const env = getServerEnv();
  if (!env.CRON_SECRET) {
    return jsonError(new AppError('NOT_CONFIGURED', 'CRON_SECRET is not configured'));
  }

  const authHeader = req.headers.get('authorization');
  if (!isAuthorizedCron(authHeader, env.CRON_SECRET)) {
    return jsonError(new AppError('UNAUTHENTICATED', 'Invalid cron authorization'));
  }

  const res = await tickPendingJobs(5);
  return resultToResponse(res);
}
