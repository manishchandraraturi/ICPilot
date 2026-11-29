import type { AppError } from '@/lib/errors';

/** Discriminated union returned across service boundaries instead of throwing. */
export type Result<T, E = AppError> = { ok: true; value: T } | { ok: false; error: E };

/** Constructs a successful Result carrying a value. */
export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

/** Constructs a failed Result carrying an error. */
export function err<E = AppError>(error: E): Result<never, E> {
  return { ok: false, error };
}
