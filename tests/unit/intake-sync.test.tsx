import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MissingFieldsCard } from '@/components/features/intake';
import {
  EMPTY_INTAKE_DATA,
  computeIntakeCompleteness,
  intakeDataSchema,
  mergeIntakeData,
} from '@/lib/intake';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe('P4/4c chat <-> form <-> checklist round-trip', () => {
  it('progresses from 0.00 -> 0.63 (disabled) -> 1.00 (enabled) -> preserves form edits on turn 2', () => {
    const turn1Extracted = intakeDataSchema.parse({
      product_name: 'ICPilot',
      one_liner: 'AI GTM Engine',
      features: ['Citation-first discovery'],
      capabilities: ['Graph reasoning'],
      constraints: ['EU GDPR'],
    });
    const afterTurn1 = mergeIntakeData(EMPTY_INTAKE_DATA, turn1Extracted);
    const c1 = computeIntakeCompleteness(afterTurn1);
    expect(c1.completeness).toBe(0.63);
    expect(afterTurn1.pricing.model).toBeNull();
    expect(afterTurn1.reference_customers).toEqual([]);

    const disabledHtml = renderToStaticMarkup(
      <MissingFieldsCard completeness={c1.completeness} missingFields={c1.missingFields} />,
    );
    expect(disabledHtml).toContain('disabled');

    const formEdited = intakeDataSchema.parse({
      ...afterTurn1,
      reference_customers: [{ name: 'Acme', outcome: '2x pipeline' }],
      pricing: { model: 'Seat + Credits', tiers: ['Pro'], acv_min: 15000, acv_max: 60000 },
    });
    const c2 = computeIntakeCompleteness(formEdited);
    expect(c2.completeness).toBe(1);

    const enabledHtml = renderToStaticMarkup(
      <MissingFieldsCard completeness={c2.completeness} missingFields={c2.missingFields} />,
    );
    expect(enabledHtml).not.toContain('Complete at least 70%');

    const turn2Extracted = intakeDataSchema.parse({
      features: ['SOC2 Type II audit trail'],
    });
    const afterTurn2 = mergeIntakeData(formEdited, turn2Extracted);
    expect(afterTurn2.features).toEqual([
      'Citation-first discovery',
      'SOC2 Type II audit trail',
    ]);
    expect(afterTurn2.reference_customers).toHaveLength(1);
    expect(afterTurn2.pricing.model).toBe('Seat + Credits');
  });
});
