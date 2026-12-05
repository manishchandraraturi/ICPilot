import { Surface } from '@/components/glass';
import { OutreachHitlWorkspace } from '@/components/features/outreach';
import { requireUser } from '@/lib/auth/session';
import { listOutreachQueueForOrg } from '@/lib/outreach';

export const dynamic = 'force-dynamic';

export default async function OutreachPage() {
  const auth = await requireUser();
  if (!auth.ok) {
    return (
      <div className="p-6">
        <Surface className="p-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Please sign in to review outreach sequences.
          </p>
        </Surface>
      </div>
    );
  }

  const queueRes = await listOutreachQueueForOrg(auth.value.orgId, false);
  const messages = queueRes.ok ? queueRes.value.messages : [];
  const candidateLeads = queueRes.ok ? queueRes.value.candidateLeads : [];

  return (
    <div className="p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-light text-[var(--text-primary)]">Outreach HITL Queue</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Review, edit, approve, or reject AI-drafted multi-channel sequences.
        </p>
      </header>
      <OutreachHitlWorkspace initialMessages={messages} candidateLeads={candidateLeads} />
    </div>
  );
}
