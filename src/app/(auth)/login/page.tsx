import { LoginForm } from '@/app/(auth)/login/login-form';

export default function LoginPage() {
  return (
    <main className="page-bg flex min-h-screen items-center justify-center p-[var(--s-6)]">
      <LoginForm />
    </main>
  );
}
