import type { IcpFields } from '@/lib/icp/schema';
import type { DiscoveryCandidate } from './schema';

export interface NegativeSignalContext {
  icpFields: IcpFields;
  suppressedDomains: ReadonlySet<string>;
  existingCustomerNames: ReadonlySet<string>;
  competitorNames: ReadonlySet<string>;
}

export interface NegativeSignalVerdict {
  excluded: boolean;
  reason: string | null;
}

const HIRING_FREEZE_REGEX =
  /\b(hiring freeze|layoffs?|laid off|workforce reduction|reduction in force|downsizing)\b/i;

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeCountryAlias(country: string): string {
  const lower = country.trim().toLowerCase();
  if (lower === 'us' || lower === 'usa' || lower === 'u.s.' || lower === 'u.s.a.') {
    return 'united states';
  }
  if (lower === 'uk' || lower === 'u.k.' || lower === 'great britain') {
    return 'united kingdom';
  }
  return lower;
}

function hasHiringFreezeSignal(candidate: DiscoveryCandidate): boolean {
  if (candidate.signal?.type === 'hiring_freeze') {
    return true;
  }
  const texts = [
    candidate.company_quote,
    candidate.signal?.title ?? '',
    candidate.signal?.detail ?? '',
  ];
  return texts.some((t) => HIRING_FREEZE_REGEX.test(t));
}

function isOutsideTargetGeography(
  hqCountry: string | null,
  geography: IcpFields['geography'],
): boolean {
  if (geography.length === 0 || !hqCountry) {
    return false;
  }
  const allowed = new Set<string>();
  for (const item of geography) {
    allowed.add(normalizeCountryAlias(item.value.region));
    for (const c of item.value.countries) {
      allowed.add(normalizeCountryAlias(c));
    }
  }
  const normalizedHq = normalizeCountryAlias(hqCountry);
  for (const entry of allowed) {
    if (normalizedHq === entry || normalizedHq.includes(entry) || entry.includes(normalizedHq)) {
      return false;
    }
  }
  return true;
}

function isOutsideHeadcountTiers(
  employeeCount: number | null,
  tiers: IcpFields['headcount_tiers'],
): boolean {
  if (tiers.length === 0 || employeeCount === null) {
    return false;
  }
  return !tiers.some((tier) => {
    const min = tier.value.min_employees;
    const max = tier.value.max_employees ?? Infinity;
    return employeeCount >= min && employeeCount <= max;
  });
}

/**
 * Evaluates a discovery candidate against the 5 default negative-signal rules
 * from architecture.md §9.7 (DIS-05).
 */
export function evaluateNegativeSignals(
  candidate: DiscoveryCandidate,
  ctx: NegativeSignalContext,
): NegativeSignalVerdict {
  if (hasHiringFreezeSignal(candidate)) {
    return {
      excluded: true,
      reason: 'Negative signal: hiring freeze or layoffs detected',
    };
  }

  if (isOutsideTargetGeography(candidate.hq_country, ctx.icpFields.geography)) {
    return {
      excluded: true,
      reason: `Outside target geography (${candidate.hq_country})`,
    };
  }

  if (isOutsideHeadcountTiers(candidate.employee_count, ctx.icpFields.headcount_tiers)) {
    return {
      excluded: true,
      reason: `Employee count (${candidate.employee_count}) outside ICP headcount tiers`,
    };
  }

  const normalizedDomain = candidate.domain?.trim().toLowerCase() ?? null;
  const normalizedCompany = normalizeName(candidate.company);
  if (
    (normalizedDomain && ctx.suppressedDomains.has(normalizedDomain)) ||
    ctx.existingCustomerNames.has(normalizedCompany)
  ) {
    return {
      excluded: true,
      reason: 'Account already in suppression or existing customer list',
    };
  }

  if (ctx.competitorNames.has(normalizedCompany)) {
    return {
      excluded: true,
      reason: 'Account is a mapped competitor',
    };
  }

  return { excluded: false, reason: null };
}
