'use client';

interface ErrorFallbackProps {
  digest?: string;
  onRetry: () => void;
}

/** Shared client error view that avoids exposing stack traces or raw upstream messages. */
export function ErrorFallback({ digest, onRetry }: ErrorFallbackProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-900">
      <section
        role="alert"
        aria-live="assertive"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h1 className="text-xl font-medium tracking-tight text-slate-900">Something went wrong</h1>
        <p className="mt-2 text-sm text-slate-600">
          An unexpected error occurred while loading this page. Please try again.
        </p>
        {digest ? <p className="mt-3 text-xs text-slate-500">Reference ID: {digest}</p> : null}
        <div className="mt-5">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Retry
          </button>
        </div>
      </section>
    </main>
  );
}
