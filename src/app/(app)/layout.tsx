import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell';

export default function AppGroupLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AppShell title="ICPilot">{children}</AppShell>;
}
