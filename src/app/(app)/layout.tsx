import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell';
import { getOptionalUser } from '@/lib/auth/session';
import { getClientEnv, getServerEnv } from '@/lib/env';

export default async function AppGroupLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = getClientEnv();
  const { APP_MODE } = getServerEnv();
  const authConfigured = Boolean(NEXT_PUBLIC_SUPABASE_URL && NEXT_PUBLIC_SUPABASE_ANON_KEY);

  let contextLabel: string | undefined = APP_MODE === 'demo' ? 'SAMPLE DATA' : undefined;
  if (authConfigured) {
    const user = await getOptionalUser();
    if (!user) {
      redirect('/login');
    }
    if (!contextLabel) {
      contextLabel = user.email ?? undefined;
    }
  }

  return (
    <AppShell title="ICPilot" contextLabel={contextLabel}>
      {children}
    </AppShell>
  );
}
