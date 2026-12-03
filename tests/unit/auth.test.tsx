import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginForm } from '@/app/(auth)/login/login-form';
import { deriveWorkspaceName } from '@/lib/auth/bootstrap';
import { assertAdmin, requireUser } from '@/lib/auth/session';

describe('auth helpers and session guard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('derives workspace name from fullName, email domain, or fallback', () => {
    expect(deriveWorkspaceName('alice@acme.example', 'Alice Founder')).toBe(
      'Alice Founder Workspace',
    );
    expect(deriveWorkspaceName('alice@acme.example', null)).toBe('Acme Workspace');
    expect(deriveWorkspaceName(null, null)).toBe('ICPilot Workspace');
  });

  it('enforces admin role in assertAdmin (positive + negative FORBIDDEN)', () => {
    const adminRes = assertAdmin({
      userId: 'u1',
      email: 'admin@acme.example',
      orgId: 'o1',
      role: 'admin',
    });
    expect(adminRes.ok).toBe(true);

    const memberRes = assertAdmin({
      userId: 'u2',
      email: 'rep@acme.example',
      orgId: 'o1',
      role: 'member',
    });
    expect(memberRes.ok).toBe(false);
    if (!memberRes.ok) {
      expect(memberRes.error.code).toBe('FORBIDDEN');
    }
  });

  it('returns NOT_CONFIGURED when Supabase env vars are missing (negative test)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

    const res = await requireUser();
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('NOT_CONFIGURED');
    }
  });
});

describe('/login form', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders email, password, Sign in, and Use demo account without leaking DEMO_USER_PASSWORD', () => {
    const sentinelPassword = 'demo-sentinel-password-never-leak-999';
    vi.stubEnv('DEMO_USER_EMAIL', 'demo@icpilot.example');
    vi.stubEnv('DEMO_USER_PASSWORD', sentinelPassword);

    const html = renderToStaticMarkup(<LoginForm />);

    expect(html).toContain('Work email');
    expect(html).toContain('Password');
    expect(html).toContain('Sign in');
    expect(html).toContain('Use demo account');
    expect(html).not.toContain(sentinelPassword);
    expect(html).not.toContain('demo@icpilot.example');
  });
});
