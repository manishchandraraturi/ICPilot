import { and, desc, eq } from 'drizzle-orm';
import { LeadsWorkspace, type ApprovedIcpOption } from '@/components/features/leads';
import { requireUser } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { icpVersions, products } from '@/lib/db/schema';
import { listLeadsForOrg, type LeadListItem } from '@/lib/discovery';

export const dynamic = 'force-dynamic';

export default async function LeadsPage() {
  const auth = await requireUser();
  const user = auth.ok ? auth.value : null;
  let initialLeads: LeadListItem[] = [];
  let approvedIcps: ApprovedIcpOption[] = [];

  if (user) {
    const [leadsRes, icpRows] = await Promise.all([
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
    ]);
    if (leadsRes.ok) {
      initialLeads = leadsRes.value;
    }
    approvedIcps = icpRows;
  }

  return <LeadsWorkspace initialLeads={initialLeads} approvedIcps={approvedIcps} />;
}
