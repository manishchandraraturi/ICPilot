'use client';

import '@/styles/globals.css';
import { ErrorFallback } from '@/app/_components/error-fallback';

interface GlobalErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** Root-level Next.js error boundary covering failures inside the root layout. */
export default function GlobalErrorPage({ error, reset }: GlobalErrorPageProps) {
  return (
    <html lang="en">
      <body>
        <ErrorFallback digest={error.digest} onRetry={reset} />
      </body>
    </html>
  );
}
