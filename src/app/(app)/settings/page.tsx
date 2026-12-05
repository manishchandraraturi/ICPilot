import { requireUser } from '@/lib/auth/session';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { getFounderProfile, type FounderProfileRecord } from '@/lib/graph';
import { SettingsClient } from './settings-client';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const env = getServerEnv();
  const clientEnv = getClientEnv();
  const llmConfigured = Boolean(
    env.GOOGLE_GENERATIVE_AI_API_KEY || (env.LLM_FALLBACK_BASE_URL && env.LLM_FALLBACK_API_KEY),
  );
  const supabaseConfigured = Boolean(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL && clientEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  let initialFounderProfile: FounderProfileRecord = {
    id: null,
    orgId: '',
    userId: '',
    fullName: null,
    linkedinUrl: null,
    employers: [],
    schools: [],
    senderName: null,
    senderEmail: null,
    physicalAddress: null,
  };

  const auth = await requireUser();
  if (auth.ok) {
    const res = await getFounderProfile(auth.value.orgId, auth.value.userId);
    if (res.ok) initialFounderProfile = res.value;
  }

  return (
    <SettingsClient
      llmConfigured={llmConfigured}
      supabaseConfigured={supabaseConfigured}
      dispatchMode={env.DISPATCH_MODE}
      initialFounderProfile={initialFounderProfile}
    />
  );
}
