import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/health/route';

describe('GET /api/health', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reports not_built and not_configured defaults when provider keys are absent', async () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', '');
    vi.stubEnv('LLM_FALLBACK_BASE_URL', '');
    vi.stubEnv('LLM_FALLBACK_API_KEY', '');
    vi.stubEnv('TAVILY_API_KEY', '');
    vi.stubEnv('SERPER_API_KEY', '');
    vi.stubEnv('HUNTER_API_KEY', '');
    vi.stubEnv('APOLLO_API_KEY', '');
    vi.stubEnv('CLEARBIT_API_KEY', '');
    vi.stubEnv('PROSPEO_API_KEY', '');
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('SMTP_PORT', '');
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASS', '');
    vi.stubEnv('SMTP_FROM', '');
    vi.stubEnv('FLEXPRICE_API_KEY', '');
    vi.stubEnv('BAND_API_KEY', '');
    vi.stubEnv('DISPATCH_MODE', '');
    vi.stubEnv('EMAIL_PROVIDER', '');

    const response = await GET();
    expect(response.status).toBe(200);

    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      ok: true,
      db: 'not_configured',
      graph: 'not_configured',
      llm: 'not_configured',
      enrichment: {
        hunter: 'not_configured',
        apollo: 'not_configured',
        clearbit: 'not_configured',
        prospeo: 'not_configured',
      },
      providers: {
        tavily: 'not_configured',
        serper: 'not_configured',
        hunter: 'not_configured',
        apollo: 'not_configured',
        clearbit: 'not_configured',
        prospeo: 'not_configured',
        email: 'not_configured',
        flexprice: 'not_configured',
        band: 'not_configured',
      },
      dispatchMode: 'dry_run',
    });
  });

  it('never leaks injected secrets in response JSON (negative security case)', async () => {
    const secrets = {
      GOOGLE_GENERATIVE_AI_API_KEY: 'AIzaSyFakeGoogleSecretValue999',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_service_role_leak_check',
      TAVILY_API_KEY: 'tvly-fake-secret-token-777',
      HUNTER_API_KEY: 'hunter-fake-secret-key-888',
      SMTP_PASS: 'smtp-super-secret-password-555',
      CRON_SECRET: 'cron-secret-value-444',
      FLEXPRICE_API_KEY: 'flexprice-secret-key-333',
      BAND_API_KEY: 'band-secret-key-222',
    };

    for (const [key, value] of Object.entries(secrets)) {
      vi.stubEnv(key, value);
    }
    vi.stubEnv('DISPATCH_MODE', 'sandbox');
    vi.stubEnv('EMAIL_PROVIDER', 'smtp');
    vi.stubEnv('SMTP_HOST', 'smtp.example');
    vi.stubEnv('SMTP_PORT', '587');
    vi.stubEnv('SMTP_USER', 'mailer');
    vi.stubEnv('SMTP_FROM', 'noreply@icpilot.example');
    vi.stubEnv('SERPER_API_KEY', '');
    vi.stubEnv('APOLLO_API_KEY', '');
    vi.stubEnv('CLEARBIT_API_KEY', '');
    vi.stubEnv('PROSPEO_API_KEY', '');

    const response = await GET();
    expect(response.status).toBe(200);

    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      ok: true,
      db: 'not_configured',
      graph: 'not_configured',
      llm: 'configured',
      enrichment: {
        hunter: 'configured',
        apollo: 'not_configured',
        clearbit: 'not_configured',
        prospeo: 'not_configured',
      },
      providers: {
        tavily: 'configured',
        serper: 'not_configured',
        hunter: 'configured',
        apollo: 'not_configured',
        clearbit: 'not_configured',
        prospeo: 'not_configured',
        email: 'configured',
        flexprice: 'configured',
        band: 'configured',
      },
      dispatchMode: 'sandbox',
    });

    const serialized = JSON.stringify(body);
    for (const secretValue of Object.values(secrets)) {
      expect(serialized).not.toContain(secretValue);
    }
    expect(serialized).not.toContain('smtp.example');
    expect(serialized).not.toContain('noreply@icpilot.example');
  });
});
