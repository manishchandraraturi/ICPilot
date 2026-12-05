import { notFound } from 'next/navigation';
import { LeadDetailView } from '@/components/features/leads';
import { SignalRefreshBar } from '@/components/features/signals';
import { requireUser } from '@/lib/auth/session';
import { getLeadDetailForOrg } from '@/lib/discovery';
import { getSignalRefreshStatus } from '@/lib/signals';

export const dynamic = 'force-dynamic';

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await requireUser();
  if (!auth.ok) notFound();
  const user = auth.value;

  const { id } = await params;
  const res = await getLeadDetailForOrg(user.orgId, id);
  if (!res.ok) notFound();

  const statusRes = await getSignalRefreshStatus(user.orgId, res.value.companyId);
  const lastRefreshedAt = statusRes.ok ? statusRes.value.lastRefreshedAt : null;
  const signalCount = statusRes.ok ? statusRes.value.signalCount : 0;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <SignalRefreshBar
          initialLastRefreshedAt={lastRefreshedAt}
          signalCount={signalCount}
          companyId={res.value.companyId}
        />
      </div>
      <LeadDetailView lead={res.value} />
    </div>
  );
}
