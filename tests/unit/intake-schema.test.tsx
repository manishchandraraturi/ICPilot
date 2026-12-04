import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { IntakeForm, MissingFieldsCard } from '@/components/features/intake';
import {
  EMPTY_INTAKE_DATA,
  computeIntakeCompleteness,
  intakeDataSchema,
} from '@/lib/intake/schema';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe('P4/4a intake schema, completeness, and UI', () => {
  it('EMPTY_INTAKE_DATA has completeness 0 and all 8 missingFields', () => {
    const res = computeIntakeCompleteness(EMPTY_INTAKE_DATA);
    expect(res.completeness).toBe(0);
    expect(res.missingFields).toHaveLength(8);
  });

  it('computes 0.75 (6/8) and 1.00 (8/8) completeness accurately', () => {
    const partial = intakeDataSchema.parse({
      product_name: 'ICPilot',
      one_liner: 'AI GTM Engine',
      features: ['ICP Engine'],
      capabilities: ['Graph Scoring'],
      constraints: ['SOC2'],
      reference_customers: [{ name: 'Acme', outcome: '2x pipeline' }],
    });
    expect(computeIntakeCompleteness(partial).completeness).toBe(0.75);

    const full = intakeDataSchema.parse({
      ...partial,
      pricing: { model: 'Seat', tiers: ['Pro'], acv_min: 12000, acv_max: 48000, currency: 'USD' },
    });
    const fullRes = computeIntakeCompleteness(full);
    expect(fullRes.completeness).toBe(1);
    expect(fullRes.missingFields).toEqual([]);
  });

  it('keeps unknown fields null/[] and lists them in missingFields (no guessing)', () => {
    const parsed = intakeDataSchema.parse({
      product_name: 'ICPilot',
      features: ['Citation-first discovery'],
    });
    expect(parsed.one_liner).toBeNull();
    expect(parsed.pricing.model).toBeNull();
    expect(parsed.pricing.acv_min).toBeNull();
    expect(parsed.pricing.acv_max).toBeNull();
    expect(parsed.geography_notes).toBeNull();
    const { missingFields } = computeIntakeCompleteness(parsed);
    expect(missingFields).toHaveLength(6);
  });

  it('rejects acv_min > acv_max and unknown keys under .strict()', () => {
    const badAcv = intakeDataSchema.safeParse({
      pricing: { model: 'Seat', acv_min: 50000, acv_max: 10000 },
    });
    expect(badAcv.success).toBe(false);

    const extraKey = intakeDataSchema.safeParse({
      product_name: 'ICPilot',
      unknown_field: 'nope',
    });
    expect(extraKey.success).toBe(false);
  });

  it('renders MissingFieldsCard disabled below 0.70 and enabled at 0.75, plus IntakeForm', () => {
    const disabledHtml = renderToStaticMarkup(
      <MissingFieldsCard completeness={0.25} missingFields={['one_liner', 'features']} />,
    );
    expect(disabledHtml).toContain('disabled');
    expect(disabledHtml).toContain('Complete at least 70% of intake fields to generate an ICP');

    const enabledHtml = renderToStaticMarkup(
      <MissingFieldsCard completeness={0.75} missingFields={['pricing.model', 'pricing.acv_range']} />,
    );
    expect(enabledHtml).not.toContain('Complete at least 70%');

    const formHtml = renderToStaticMarkup(
      <IntakeForm initialData={EMPTY_INTAKE_DATA} onSave={() => {}} />,
    );
    expect(formHtml).toContain('Structured Product Intake');
    expect(formHtml).toContain('Save intake');
  });
});
