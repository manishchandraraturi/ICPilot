import { getClientEnv, getServerEnv } from '@/lib/env';
import { SettingsClient } from './settings-client';

export default function SettingsPage() {
  const env = getServerEnv();
  const clientEnv = getClientEnv();
  const llmConfigured = Boolean(
    env.GOOGLE_GENERATIVE_AI_API_KEY || (env.LLM_FALLBACK_BASE_URL && env.LLM_FALLBACK_API_KEY),
  );
  const supabaseConfigured = Boolean(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL && clientEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  return (
    <SettingsClient
      llmConfigured={llmConfigured}
      supabaseConfigured={supabaseConfigured}
      dispatchMode={env.DISPATCH_MODE}
    />
  );
}
