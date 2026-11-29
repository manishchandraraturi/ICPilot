'use client';

import { ErrorFallback } from '@/app/_components/error-fallback';

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** Route-level Next.js error boundary. */
export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return <ErrorFallback digest={error.digest} onRetry={reset} />;
}
