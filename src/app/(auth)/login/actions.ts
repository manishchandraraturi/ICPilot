'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { ensureUserOrg } from '@/lib/auth/bootstrap';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';
import { getServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';

export interface LoginActionState {
  error: string | null;
}

const loginSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address.'),
    password: z.string().min(6, 'Password must be at least 6 characters.'),
  })
  .strict();

function toFriendlyAuthError(caught: unknown, fallback: string): LoginActionState {
  if (caught instanceof AppError && caught.code === 'NOT_CONFIGURED') {
    return { error: 'Supabase Auth is not configured in environment variables.' };
  }
  return { error: fallback };
}

/** Signs in with email and password, bootstraps org if needed, and redirects to /. */
export async function loginWithPasswordAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' };
  }

  let signedIn = false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error || !data.user) {
      return { error: 'Invalid email or password.' };
    }
    const orgRes = await ensureUserOrg({
      userId: data.user.id,
      email: data.user.email ?? null,
    });
    if (!orgRes.ok) {
      return { error: 'Signed in, but workspace initialization failed. Please retry.' };
    }
    signedIn = true;
  } catch (caught) {
    return toFriendlyAuthError(caught, 'Unable to sign in right now. Please try again.');
  }

  if (signedIn) {
    redirect('/');
  }
  return { error: null };
}

/** Signs in using server-only DEMO_USER_* credentials without exposing them to the client. */
export async function loginWithDemoAction(): Promise<LoginActionState> {
  const { DEMO_USER_EMAIL, DEMO_USER_PASSWORD } = getServerEnv();
  if (!DEMO_USER_EMAIL || !DEMO_USER_PASSWORD) {
    return { error: 'Demo account is not configured in environment variables.' };
  }

  let signedIn = false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: DEMO_USER_EMAIL,
      password: DEMO_USER_PASSWORD,
    });
    if (error || !data.user) {
      return { error: 'Demo account sign-in failed. Please check demo user configuration.' };
    }
    const orgRes = await ensureUserOrg({
      userId: data.user.id,
      email: data.user.email ?? null,
      fullName: 'Demo Founder',
    });
    if (!orgRes.ok) {
      return { error: 'Demo workspace initialization failed. Please retry.' };
    }
    signedIn = true;
  } catch (caught) {
    return toFriendlyAuthError(caught, 'Unable to sign in with the demo account.');
  }

  if (signedIn) {
    redirect('/');
  }
  return { error: null };
}

/** Signs out the current user and redirects to /login. */
export async function logoutAction(): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch (caught) {
    if (caught instanceof AppError && caught.code === 'NOT_CONFIGURED') {
      redirect('/login');
    }
  }
  redirect('/login');
}
