import { IcpWorkspace } from '@/components/features/icp';
import { getOptionalUser } from '@/lib/auth/session';
import {
  listExpansionSegments,
  listIcpVersions,
  type ExpansionSegmentRecord,
} from '@/lib/icp';
import { getOrCreateActiveIntake } from '@/lib/intake';

export default async function IcpPage() {
  const user = await getOptionalUser();
  if (user) {
    const intakeRes = await getOrCreateActiveIntake(user.orgId);
    if (intakeRes.ok) {
      const versionsRes = await listIcpVersions(user.orgId, intakeRes.value.productId);
      const versions = versionsRes.ok ? versionsRes.value : [];
      let expansions: ExpansionSegmentRecord[] = [];
      if (versions[0]) {
        const expRes = await listExpansionSegments(user.orgId, versions[0].id);
        if (expRes.ok) expansions = expRes.value;
      }
      return (
        <IcpWorkspace
          initialVersions={versions}
          initialExpansions={expansions}
          completeness={intakeRes.value.completeness}
        />
      );
    }
  }

  return <IcpWorkspace initialVersions={[]} initialExpansions={[]} completeness={0} />;
}
