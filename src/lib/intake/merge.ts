import { z } from 'zod';
import {
  intakeDataSchema,
  type IntakeData,
  type ReferenceCustomer,
} from './schema';

export const intakeChatTurnOutputSchema = z
  .object({
    extracted: intakeDataSchema,
    assistant_reply: z.string().trim().min(1),
  })
  .strict();

export type IntakeChatTurnOutput = z.infer<typeof intakeChatTurnOutputSchema>;

function mergeStringArrays(current: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...current, ...incoming]) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function mergeReferenceCustomers(
  current: ReferenceCustomer[],
  incoming: ReferenceCustomer[],
): ReferenceCustomer[] {
  const byName = new Map<string, ReferenceCustomer>();
  for (const c of current) {
    byName.set(c.name.trim().toLowerCase(), c);
  }
  for (const c of incoming) {
    const key = c.name.trim().toLowerCase();
    const existing = byName.get(key);
    if (!existing) {
      byName.set(key, c);
    } else {
      byName.set(key, {
        name: c.name,
        industry: c.industry ?? existing.industry,
        size: c.size ?? existing.size,
        outcome: c.outcome || existing.outcome,
      });
    }
  }
  return Array.from(byName.values());
}

export function mergeIntakeData(current: IntakeData, incoming: IntakeData): IntakeData {
  const hasIncomingPricing =
    incoming.pricing.model !== null ||
    incoming.pricing.acv_min !== null ||
    incoming.pricing.acv_max !== null ||
    incoming.pricing.tiers.length > 0;

  let acvMin = incoming.pricing.acv_min ?? current.pricing.acv_min;
  let acvMax = incoming.pricing.acv_max ?? current.pricing.acv_max;
  if (acvMin !== null && acvMax !== null && acvMin > acvMax) {
    const tmp = acvMin;
    acvMin = acvMax;
    acvMax = tmp;
  }

  return {
    product_name: incoming.product_name ?? current.product_name,
    one_liner: incoming.one_liner ?? current.one_liner,
    features: mergeStringArrays(current.features, incoming.features),
    capabilities: mergeStringArrays(current.capabilities, incoming.capabilities),
    constraints: mergeStringArrays(current.constraints, incoming.constraints),
    reference_customers: mergeReferenceCustomers(
      current.reference_customers,
      incoming.reference_customers,
    ),
    pricing: {
      model: incoming.pricing.model ?? current.pricing.model,
      tiers: mergeStringArrays(current.pricing.tiers, incoming.pricing.tiers),
      acv_min: acvMin,
      acv_max: acvMax,
      currency: hasIncomingPricing ? incoming.pricing.currency : current.pricing.currency,
    },
    geography_notes: incoming.geography_notes ?? current.geography_notes,
  };
}
