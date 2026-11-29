/** Canonical application error codes mapped cleanly to HTTP statuses. */
export type ErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'CREDITS_EXHAUSTED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'NOT_CONFIGURED'
  | 'RATE_LIMITED'
  | 'UPSTREAM'
  | 'INTERNAL';

const HTTP_STATUS_MAP: Record<ErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  CREDITS_EXHAUSTED: 402,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  NOT_CONFIGURED: 424,
  RATE_LIMITED: 429,
  UPSTREAM: 502,
  INTERNAL: 500,
};

export interface AppErrorOptions {
  details?: Record<string, unknown>;
  cause?: unknown;
}

/** Structured application error carrying an explicit ErrorCode and optional metadata. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details?: Record<string, unknown>;
  override readonly cause?: unknown;

  constructor(code: ErrorCode, message: string, options?: AppErrorOptions) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = code;
    this.details = options?.details;
    this.cause = options?.cause;
  }
}

/** Maps an AppError code to its corresponding HTTP status code. */
export function toHttpStatus(code: ErrorCode): number {
  return HTTP_STATUS_MAP[code];
}

/** Serializes an AppError into the public API envelope without stack traces or internal details. */
export function errorToJson(err: AppError): {
  ok: false;
  error: { code: ErrorCode; message: string };
} {
  return {
    ok: false,
    error: {
      code: err.code,
      message: err.message,
    },
  };
}
