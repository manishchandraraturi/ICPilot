'use client';

import { useActionState, useTransition } from 'react';
import { Chip, NavyPill, Surface } from '@/components/glass';
import {
  loginWithDemoAction,
  loginWithPasswordAction,
  type LoginActionState,
} from '@/app/(auth)/login/actions';

const INITIAL_STATE: LoginActionState = { error: null };

/** Glass login form with email/password sign-in and one-click server-side demo login. */
export function LoginForm() {
  const [formState, formAction, formPending] = useActionState(loginWithPasswordAction, INITIAL_STATE);
  const [demoState, demoAction, demoPending] = useActionState(loginWithDemoAction, INITIAL_STATE);
  const [, startTransition] = useTransition();

  const errorMessage = demoState.error ?? formState.error;

  return (
    <Surface className="w-full max-w-[420px] p-8">
      <div className="flex items-center gap-[var(--s-3)]">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--accent-brand)] text-[var(--ink-on-navy)]"
        >
          <svg viewBox="0 0 16 16" className="h-4 w-4 fill-current">
            <rect x="3" y="3" width="4" height="4" rx="1" />
            <rect x="9" y="3" width="4" height="4" rx="1" opacity="0.7" />
            <rect x="3" y="9" width="4" height="4" rx="1" opacity="0.7" />
            <rect x="9" y="9" width="4" height="4" rx="1" />
          </svg>
        </span>
        <span className="text-[16px] font-medium text-[var(--ink-900)]">ICPilot</span>
      </div>

      <h1 className="mt-[var(--s-6)] type-page-title">Welcome back</h1>
      <p className="mt-1 type-sublabel">Sign in to your B2B go-to-market workspace</p>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-[var(--s-4)] rounded-[var(--r-tile)] border border-[var(--bad)]/30 bg-[var(--glass-3)] px-[var(--s-4)] py-[var(--s-3)] text-[13px] text-[var(--bad)]"
        >
          {errorMessage}
        </div>
      ) : null}

      <form action={formAction} className="mt-[var(--s-5)] space-y-[var(--s-4)]">
        <div>
          <label htmlFor="login-email" className="block type-sublabel">
            Work email
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="founder@company.example"
            className="glass-chip focus-ring mt-1.5 h-[40px] w-full px-[var(--s-4)] text-[14px] text-[var(--ink-900)] placeholder:text-[var(--ink-600)]"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="block type-sublabel">
            Password
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            className="glass-chip focus-ring mt-1.5 h-[40px] w-full px-[var(--s-4)] text-[14px] text-[var(--ink-900)] placeholder:text-[var(--ink-600)]"
          />
        </div>

        <NavyPill type="submit" loading={formPending} className="w-full">
          Sign in
        </NavyPill>
      </form>

      <div className="my-[var(--s-5)] flex items-center gap-[var(--s-3)]">
        <span className="h-px flex-1 bg-[var(--glass-divider)]" />
        <span className="type-axis">or</span>
        <span className="h-px flex-1 bg-[var(--glass-divider)]" />
      </div>

      <Chip
        asButton
        disabled={demoPending}
        onClick={() => startTransition(() => demoAction())}
        className="w-full justify-center"
      >
        {demoPending ? 'Signing in to demo…' : 'Use demo account'}
      </Chip>
    </Surface>
  );
}
