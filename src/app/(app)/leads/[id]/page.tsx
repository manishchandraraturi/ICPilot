import { notFound } from 'next/navigation';
import { LeadDetailView } from '@/components/features/leads';
import { requireUser } from '@/lib/auth/session';
import { getLeadDetailForOrg } from '@/lib/discovery';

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

  return <LeadDetailView lead={res.value} />;
}
