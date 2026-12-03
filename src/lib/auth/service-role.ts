import { createClient } from '@supabase/supabase-js';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';

/** Creates a non-persistent Supabase service-role client for server-only jobs and webhooks. */
export function createServiceRoleClient() {
  const { NEXT_PUBLIC_SUPABASE_URL } = getClientEnv();
  const { SUPABASE_SERVICE_ROLE_KEY } = getServerEnv();

  if (!NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new AppError('NOT_CONFIGURED', 'Supabase service role is not configured');
  }

  return createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
