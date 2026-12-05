import { resolveMx } from 'node:dns/promises';

export interface MxCheckResult {
  mxValid: boolean;
  mxRecords: string[];
}

export type MxResolver = (domain: string) => Promise<Array<{ exchange: string; priority: number }>>;

/**
 * Verifies whether a domain has valid MX records using node:dns/promises.
 * Never throws; returns mxValid: false on NXDOMAIN, NODATA, or timeout.
 */
export async function verifyDomainMx(
  domain: string,
  resolver: MxResolver = resolveMx,
): Promise<MxCheckResult> {
  const clean = domain.trim().toLowerCase();
  if (!clean) {
    return { mxValid: false, mxRecords: [] };
  }

  try {
    const records = await Promise.race([
      resolver(clean),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('MX timeout')), 5000)),
    ]);
    const exchanges = records.map((r) => r.exchange).filter(Boolean);
    return {
      mxValid: exchanges.length > 0,
      mxRecords: exchanges,
    };
  } catch {
    return { mxValid: false, mxRecords: [] };
  }
}
