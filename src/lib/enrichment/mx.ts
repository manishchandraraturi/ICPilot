import { resolveMx } from 'node:dns/promises';

export interface MxCheckResult {
  domain: string;
  mxValid: boolean;
  records: Array<{ exchange: string; priority: number }>;
  error?: string;
}

export type MxResolverFn = (
  domain: string,
) => Promise<Array<{ exchange: string; priority: number }>>;

export function extractEmailDomain(emailOrDomain: string): string | null {
  const trimmed = emailOrDomain.trim().toLowerCase();
  if (!trimmed) return null;
  const atIdx = trimmed.lastIndexOf('@');
  const domain = atIdx >= 0 ? trimmed.slice(atIdx + 1) : trimmed;
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
    return null;
  }
  return domain;
}

export async function verifyEmailDomainMx(
  emailOrDomain: string,
  opts?: { resolveMxFn?: MxResolverFn; timeoutMs?: number },
): Promise<MxCheckResult> {
  const domain = extractEmailDomain(emailOrDomain);
  if (!domain) {
    return {
      domain: emailOrDomain,
      mxValid: false,
      records: [],
      error: 'Invalid domain syntax',
    };
  }

  const fn = opts?.resolveMxFn ?? resolveMx;
  const timeoutMs = opts?.timeoutMs ?? 5000;

  try {
    const records = await Promise.race([
      fn(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('MX lookup timeout')), timeoutMs),
      ),
    ]);
    const validRecords = records
      .filter((r) => Boolean(r.exchange))
      .sort((a, b) => a.priority - b.priority);

    return {
      domain,
      mxValid: validRecords.length > 0,
      records: validRecords,
    };
  } catch (error) {
    return {
      domain,
      mxValid: false,
      records: [],
      error: String(error),
    };
  }
}
