import { getOptionalUser } from '@/lib/auth/session';
import {
  EMPTY_INTAKE_DATA,
  computeIntakeCompleteness,
  getOrCreateActiveIntake,
  listIntakeMessages,
  type IntakeMessageRecord,
  type IntakeRecord,
} from '@/lib/intake';
import { IntakeWorkspace } from './intake-workspace';

export default async function IntakePage() {
  const user = await getOptionalUser();
  if (user) {
    const res = await getOrCreateActiveIntake(user.orgId);
    if (res.ok) {
      const msgRes = await listIntakeMessages(user.orgId, res.value.intakeId);
      const messages: IntakeMessageRecord[] = msgRes.ok ? msgRes.value : [];
      return <IntakeWorkspace initialRecord={res.value} initialMessages={messages} />;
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

  return <IntakeWorkspace initialRecord={fallbackRecord} initialMessages={[]} />;
}
