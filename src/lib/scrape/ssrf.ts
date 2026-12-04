import dns from 'node:dns';
import net from 'node:net';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

export type DnsLookupFn = (
  hostname: string,
) => Promise<Array<{ address: string; family: number }>>;

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIPv4(clean)) {
    return isBlockedIpv4(clean);
  }
  if (!net.isIPv6(clean)) {
    return true;
  }
  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isBlockedIpv4(mapped);
  }
  if (clean === '::' || clean === '::1') return true;
  if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
  if (clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
    return true;
  }
  if (clean.startsWith('ff')) return true;
  return false;
}

export function isLinkedInHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return h === 'linkedin.com' || h.endsWith('.linkedin.com');
}

export async function validateScrapeUrl(
  rawUrl: string,
  options?: { dnsLookup?: DnsLookupFn; allowUnsafeLoopbackForTest?: boolean },
): Promise<Result<URL, AppError>> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return err(new AppError('VALIDATION', 'Invalid URL'));
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return err(new AppError('VALIDATION', `Unsupported URL protocol: ${parsed.protocol}`));
  }

  if (!options?.allowUnsafeLoopbackForTest) {
    if (parsed.port !== '' && parsed.port !== '80' && parsed.port !== '443') {
      return err(new AppError('FORBIDDEN', `Custom port ${parsed.port} is not allowed`));
    }
  }

  const host = parsed.hostname.toLowerCase();
  if (isLinkedInHost(host)) {
    return err(new AppError('FORBIDDEN', 'Scraping LinkedIn is prohibited'));
  }

  if (
    !options?.allowUnsafeLoopbackForTest &&
    (host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal'))
  ) {
    return err(new AppError('FORBIDDEN', 'Local or internal hostnames are not allowed'));
  }

  if (net.isIP(host) !== 0) {
    if (!options?.allowUnsafeLoopbackForTest && isBlockedIpAddress(host)) {
      return err(new AppError('FORBIDDEN', 'Blocked IP address'));
    }
    return ok(parsed);
  }

  try {
    const lookupFn: DnsLookupFn =
      options?.dnsLookup ?? ((h) => dns.promises.lookup(h, { all: true }));
    const records = await lookupFn(host);
    if (records.length === 0) {
      return err(new AppError('FORBIDDEN', 'Hostname did not resolve to any IP'));
    }
    for (const rec of records) {
      if (!options?.allowUnsafeLoopbackForTest && isBlockedIpAddress(rec.address)) {
        return err(
          new AppError(
            'FORBIDDEN',
            'Target resolves to a blocked private or internal network address',
          ),
        );
      }
    }
    return ok(parsed);
  } catch {
    return err(new AppError('FORBIDDEN', 'DNS resolution failed for target host'));
  }
}
