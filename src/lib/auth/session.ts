import { ensureUserOrg } from '@/lib/auth/bootstrap';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

export interface AuthContext {
  userId: string;
  email: string | null;
  orgId: string;
  role: string;
}

/** Verifies the Supabase session server-side and resolves orgId/role from org_members. */
export async function requireUser(): Promise<Result<AuthContext>> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return err(new AppError('UNAUTHENTICATED', 'Authentication required'));
    }

    const fullName =
      typeof data.user.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name
        : null;

    const orgRes = await ensureUserOrg({
      userId: data.user.id,
      email: data.user.email ?? null,
      fullName,
    });
    if (!orgRes.ok) {
      return orgRes;
    }

    return ok({
      userId: data.user.id,
      email: data.user.email ?? null,
      orgId: orgRes.value.orgId,
      role: orgRes.value.role,
    });
  } catch (caught) {
    if (caught instanceof AppError) {
      return err(caught);
    }
    return err(new AppError('UNAUTHENTICATED', 'Authentication required', { cause: caught }));
  }
}

/** Returns the verified AuthContext when signed in, or null when unauthenticated/unconfigured. */
export async function getOptionalUser(): Promise<AuthContext | null> {
  const res = await requireUser();
  return res.ok ? res.value : null;
}

/** Enforces admin role for sensitive org actions (security.md §3). */
export function assertAdmin(ctx: AuthContext): Result<true> {
  if (ctx.role !== 'admin') {
    return err(new AppError('FORBIDDEN', 'Admin role required'));
  }
  return ok(true);
}
