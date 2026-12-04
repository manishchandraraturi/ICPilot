import { IcpWorkspace } from '@/components/features/icp';
import { getOptionalUser } from '@/lib/auth/session';
import { listIcpVersions } from '@/lib/icp';
import { getOrCreateActiveIntake } from '@/lib/intake';

export default async function IcpPage() {
  const user = await getOptionalUser();
  if (user) {
    const intakeRes = await getOrCreateActiveIntake(user.orgId);
    if (intakeRes.ok) {
      const versionsRes = await listIcpVersions(user.orgId, intakeRes.value.productId);
      const versions = versionsRes.ok ? versionsRes.value : [];
      return (
        <IcpWorkspace
          initialVersions={versions}
          completeness={intakeRes.value.completeness}
        />
      );
    }
  }

  return <IcpWorkspace initialVersions={[]} completeness={0} />;
}
