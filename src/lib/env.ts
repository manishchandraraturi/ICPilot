import { z } from 'zod';
import { AppError } from '@/lib/errors';

function emptyToUndefined(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
}

const optionalString = () => z.preprocess(emptyToUndefined, z.string().min(1).optional());
const optionalUrl = () => z.preprocess(emptyToUndefined, z.string().url().optional());
const optionalEmail = () => z.preprocess(emptyToUndefined, z.string().email().optional());

/** Public client-side environment variables only (never secrets). */
export const clientEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('http://localhost:3000'),
  ),
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalString(),
});

/** Server-only environment variables defined in architecture.md section 8. */
export const serverEnvSchema = z.object({
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(['development', 'test', 'production']).default('development'),
  ),
  APP_MODE: z.preprocess(emptyToUndefined, z.enum(['real', 'demo']).default('real')),
  SUPABASE_SERVICE_ROLE_KEY: optionalString(),
  DATABASE_URL: optionalString(),
  DATABASE_URL_TEST: optionalString(),
  NEO4J_URI: optionalString(),
  NEO4J_USERNAME: optionalString(),
  NEO4J_PASSWORD: optionalString(),
  LLM_PROVIDER: z.preprocess(emptyToUndefined, z.enum(['google']).default('google')),
  LLM_MODEL: optionalString(),
  EMBED_MODEL: optionalString(),
  EMBED_DIM: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(768)),
  GOOGLE_GENERATIVE_AI_API_KEY: optionalString(),
  LLM_FALLBACK_BASE_URL: optionalUrl(),
  LLM_FALLBACK_API_KEY: optionalString(),
  TAVILY_API_KEY: optionalString(),
  SERPER_API_KEY: optionalString(),
  HUNTER_API_KEY: optionalString(),
  APOLLO_API_KEY: optionalString(),
  CLEARBIT_API_KEY: optionalString(),
  PROSPEO_API_KEY: optionalString(),
  DISPATCH_MODE: z.preprocess(
    emptyToUndefined,
    z.enum(['dry_run', 'sandbox', 'live']).default('dry_run'),
  ),
  EMAIL_PROVIDER: z.preprocess(
    emptyToUndefined,
    z.enum(['smtp', 'gmail', 'sendgrid']).default('smtp'),
  ),
  SMTP_HOST: optionalString(),
  SMTP_PORT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().max(65535).optional(),
  ),
  SMTP_USER: optionalString(),
  SMTP_PASS: optionalString(),
  SMTP_FROM: optionalString(),
  GMAIL_CLIENT_ID: optionalString(),
  GMAIL_CLIENT_SECRET: optionalString(),
  GMAIL_REFRESH_TOKEN: optionalString(),
  SENDGRID_API_KEY: optionalString(),
  SENDGRID_WEBHOOK_PUBLIC_KEY: optionalString(),
  SANDBOX_ALLOWED_RECIPIENTS: optionalString(),
  SENDER_PHYSICAL_ADDRESS: optionalString(),
  UNSUBSCRIBE_SECRET: optionalString(),
  CRON_SECRET: optionalString(),
  WEBHOOK_SECRET: optionalString(),
  FLEXPRICE_API_KEY: optionalString(),
  FLEXPRICE_BASE_URL: optionalUrl(),
  BAND_API_KEY: optionalString(),
  BAND_WORKSPACE_ID: optionalString(),
  DEMO_USER_EMAIL: optionalEmail(),
  DEMO_USER_PASSWORD: optionalString(),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type RawEnv = NodeJS.ProcessEnv | Record<string, string | undefined>;

function formatValidationIssues(scope: string, error: z.ZodError): AppError {
  const fields = error.issues.map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`);
  return new AppError(
    'VALIDATION',
    `Invalid ${scope} environment configuration: ${fields.join('; ')}`,
  );
}

/** Validates and parses public client environment variables from a raw env record. */
export function parseClientEnv(raw: RawEnv): ClientEnv {
  const parsed = clientEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: raw.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: raw.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: raw.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  if (!parsed.success) {
    throw formatValidationIssues('client', parsed.error);
  }
  return parsed.data;
}

/** Validates and parses server environment variables from a raw env record. */
export function parseServerEnv(raw: RawEnv): ServerEnv {
  const parsed = serverEnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw formatValidationIssues('server', parsed.error);
  }
  return parsed.data;
}

/** Returns validated public client environment variables safe for browser and server use. */
export function getClientEnv(): ClientEnv {
  return parseClientEnv({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

/** Returns validated server environment variables; throws if invoked in a browser context. */
export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new AppError('INTERNAL', 'getServerEnv must not be called in a browser context');
  }
  return parseServerEnv(process.env);
}
