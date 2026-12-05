import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getEnrichmentProviderStatuses } from '@/lib/enrichment';
import { getServerEnv, type ServerEnv } from '@/lib/env';
import { isNeo4jConfigured } from '@/lib/graph/neo4j';
import { AppError, errorToJson, toHttpStatus } from '@/lib/errors';
import { createRequestLogger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

type ProviderStatus = 'configured' | 'not_configured';

interface HealthPayload {
  ok: true;
  db: ProviderStatus;
  graph: ProviderStatus;
  llm: ProviderStatus;
  providers: {
    tavily: ProviderStatus;
    serper: ProviderStatus;
    hunter: ProviderStatus;
    apollo: ProviderStatus;
    clearbit: ProviderStatus;
    prospeo: ProviderStatus;
    email: ProviderStatus;
    flexprice: ProviderStatus;
    band: ProviderStatus;
  };
  enrichment: Record<'hunter' | 'apollo' | 'clearbit' | 'prospeo', ProviderStatus>;
  dispatchMode: ServerEnv['DISPATCH_MODE'];
}

function toStatus(configured: boolean): ProviderStatus {
  return configured ? 'configured' : 'not_configured';
}

function isEmailConfigured(env: ServerEnv): boolean {
  switch (env.EMAIL_PROVIDER) {
    case 'smtp':
      return Boolean(
        env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM,
      );
    case 'gmail':
      return Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN);
    case 'sendgrid':
      return Boolean(env.SENDGRID_API_KEY);
  }
}

function buildHealthPayload(env: ServerEnv): HealthPayload {
  const llmConfigured = Boolean(
    env.GOOGLE_GENERATIVE_AI_API_KEY || (env.LLM_FALLBACK_BASE_URL && env.LLM_FALLBACK_API_KEY),
  );

  return {
    ok: true,
    db: toStatus(Boolean(env.DATABASE_URL)),
    graph: isNeo4jConfigured(env) ? 'configured' : 'not_configured',
    llm: toStatus(llmConfigured),
    enrichment: getEnrichmentProviderStatuses(env),
    providers: {
      tavily: toStatus(Boolean(env.TAVILY_API_KEY)),
      serper: toStatus(Boolean(env.SERPER_API_KEY)),
      hunter: toStatus(Boolean(env.HUNTER_API_KEY)),
      apollo: toStatus(Boolean(env.APOLLO_API_KEY)),
      clearbit: toStatus(Boolean(env.CLEARBIT_API_KEY)),
      prospeo: toStatus(Boolean(env.PROSPEO_API_KEY)),
      email: toStatus(isEmailConfigured(env)),
      flexprice: toStatus(Boolean(env.FLEXPRICE_API_KEY)),
      band: toStatus(Boolean(env.BAND_API_KEY)),
    },
    dispatchMode: env.DISPATCH_MODE,
  };
}

/** Returns integration configuration and subsystem readiness statuses without leaking secrets. */
export async function GET(): Promise<NextResponse> {
  const requestId = randomUUID();
  const reqLogger = createRequestLogger({ requestId });

  try {
    const env = getServerEnv();
    const payload = buildHealthPayload(env);
    reqLogger.info({ route: '/api/health' }, 'Health check completed');
    return NextResponse.json(payload, { status: 200 });
  } catch (caught) {
    const appError =
      caught instanceof AppError
        ? caught
        : new AppError('INTERNAL', 'Health check failed unexpectedly', { cause: caught });
    reqLogger.error({ route: '/api/health', err: appError }, 'Health check failed');
    return NextResponse.json(errorToJson(appError), { status: toHttpStatus(appError.code) });
  }
}
