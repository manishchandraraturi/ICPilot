import { createHash } from 'node:crypto';
import pino, { type DestinationStream, type Logger, type LoggerOptions } from 'pino';

const SECRET_KEY_PATTERN = /key|secret|token|password/i;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const MAX_LOG_DEPTH = 10;

export interface RequestLogContext {
  requestId: string;
  orgId?: string;
  runId?: string;
}

/** Hashes email addresses inside text using an 8-character SHA-256 prefix. */
export function maskEmails(text: string): string {
  return text.replace(EMAIL_PATTERN, (email) => {
    const hash = createHash('sha256').update(email.toLowerCase()).digest('hex').slice(0, 8);
    return `email:${hash}`;
  });
}

function sanitizeError(
  error: Error,
  seen: WeakSet<object>,
  depth: number,
): Record<string, unknown> {
  seen.add(error);
  const sanitized: Record<string, unknown> = {
    name: error.name,
    message: maskEmails(error.message),
  };

  if ('code' in error && typeof error.code === 'string') {
    sanitized.code = error.code;
  }

  if ('details' in error && error.details !== undefined) {
    sanitized.details = sanitizeValue(error.details, seen, depth + 1);
  }

  return sanitized;
}

function sanitizeObject(
  obj: object,
  seen: WeakSet<object>,
  depth: number,
): Record<string, unknown> {
  seen.add(obj);
  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(obj)) {
    out[key] = SECRET_KEY_PATTERN.test(key) ? '[REDACTED]' : sanitizeValue(value, seen, depth + 1);
  }

  return out;
}

function sanitizeValue(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (depth > MAX_LOG_DEPTH) {
    return '[MaxDepth]';
  }
  if (typeof value === 'string') {
    return maskEmails(value);
  }
  if (value === null || typeof value !== 'object') {
    return typeof value === 'bigint' ? value.toString() : value;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value instanceof Error) {
    return sanitizeError(value, seen, depth);
  }
  if (Array.isArray(value)) {
    seen.add(value);
    return value.map((item) => sanitizeValue(item, seen, depth + 1));
  }

  return sanitizeObject(value, seen, depth);
}

/** Recursively redacts secret keys and masks email PII in any log payload. */
export function sanitizeForLog(input: unknown): unknown {
  return sanitizeValue(input, new WeakSet<object>(), 0);
}

function buildLoggerOptions(): LoggerOptions {
  return {
    level: 'info',
    base: undefined,
    timestamp: pino.stdTimeFunctions.isoTime,
    hooks: {
      logMethod(inputArgs, method) {
        const sanitized = inputArgs.map((arg) => sanitizeForLog(arg));
        Reflect.apply(method, this, sanitized);
      },
    },
  };
}

/** Creates a pino JSON logger instance with built-in secret redaction and email masking. */
export function createLogger(destination?: DestinationStream): Logger {
  const options = buildLoggerOptions();
  return destination ? pino(options, destination) : pino(options);
}

/** Shared server-side JSON logger. */
export const logger: Logger = createLogger();

/** Creates a child logger bound with sanitized request, organization, and run identifiers. */
export function createRequestLogger(
  context: RequestLogContext,
  baseLogger: Logger = logger,
): Logger {
  const bindings: Record<string, unknown> = {
    requestId: context.requestId,
  };
  if (context.orgId !== undefined) {
    bindings.orgId = context.orgId;
  }
  if (context.runId !== undefined) {
    bindings.runId = context.runId;
  }

  return baseLogger.child(sanitizeObject(bindings, new WeakSet<object>(), 0));
}
