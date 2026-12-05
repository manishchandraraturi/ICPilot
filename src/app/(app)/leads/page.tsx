import { and, desc, eq } from 'drizzle-orm';
import { LeadsWorkspace, type ApprovedIcpOption } from '@/components/features/leads';
import { SignalRefreshBar } from '@/components/features/signals';
import { requireUser } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { icpVersions, products } from '@/lib/db/schema';
import { listLeadsForOrg, type LeadListItem } from '@/lib/discovery';
import { getSignalRefreshStatus } from '@/lib/signals';

export const dynamic = 'force-dynamic';

export default async function LeadsPage() {
  const auth = await requireUser();
  const user = auth.ok ? auth.value : null;
  let initialLeads: LeadListItem[] = [];
  let approvedIcps: ApprovedIcpOption[] = [];
  let lastRefreshedAt: string | null = null;
  let signalCount = 0;

  if (user) {
    const [leadsRes, icpRows, signalStatusRes] = await Promise.all([
      listLeadsForOrg({ orgId: user.orgId, includeExcluded: false, includeDemo: false }),
      getDb()
        .select({
          id: icpVersions.id,
          version: icpVersions.version,
          productName: products.name,
        })
        .from(icpVersions)
        .innerJoin(products, eq(icpVersions.productId, products.id))
        .where(and(eq(icpVersions.orgId, user.orgId), eq(icpVersions.status, 'approved')))
        .orderBy(desc(icpVersions.version))
        .limit(10),
      getSignalRefreshStatus(user.orgId),
    ]);
    if (leadsRes.ok) {
      initialLeads = leadsRes.value;
    }
    approvedIcps = icpRows;
    if (signalStatusRes.ok) {
      lastRefreshedAt = signalStatusRes.value.lastRefreshedAt;
      signalCount = signalStatusRes.value.signalCount;
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <SignalRefreshBar initialLastRefreshedAt={lastRefreshedAt} signalCount={signalCount} />
      </div>
      <LeadsWorkspace initialLeads={initialLeads} approvedIcps={approvedIcps} />
    </div>
  );
}
