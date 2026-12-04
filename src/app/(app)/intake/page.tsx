import { getOptionalUser } from '@/lib/auth/session';
import {
  EMPTY_INTAKE_DATA,
  computeIntakeCompleteness,
  getOrCreateActiveIntake,
  type IntakeRecord,
} from '@/lib/intake';
import { IntakeWorkspace } from './intake-workspace';

export default async function IntakePage() {
  const user = await getOptionalUser();
  if (user) {
    const res = await getOrCreateActiveIntake(user.orgId);
    if (res.ok) {
      return <IntakeWorkspace initialRecord={res.value} />;
    }
  }

  const { missingFields, completeness } = computeIntakeCompleteness(EMPTY_INTAKE_DATA);
  const fallbackRecord: IntakeRecord = {
    productId: '',
    intakeId: '',
    orgId: '',
    isDemo: false,
    data: EMPTY_INTAKE_DATA,
    missingFields,
    completeness,
    updatedAt: new Date().toISOString(),
  };

  return <IntakeWorkspace initialRecord={fallbackRecord} />;
}
