const ROBOTS_CACHE = new Map<string, { expiresAt: number; text: string | null }>();
const ROBOTS_TTL_MS = 10 * 60 * 1000;

export function isPathAllowedByRobots(
  robotsTxt: string,
  path: string,
  userAgent = 'ICPilotBot',
): boolean {
  const lines = robotsTxt.split(/\r?\n/);
  let active = false;
  let bestAllow = -1;
  let bestDisallow = -1;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0]?.trim() ?? '';
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'user-agent') {
      const ua = val.toLowerCase();
      active = ua === '*' || ua === userAgent.toLowerCase();
      continue;
    }

    if (!active) continue;
    if (key === 'allow' && val && path.startsWith(val)) {
      bestAllow = Math.max(bestAllow, val.length);
    } else if (key === 'disallow' && val && path.startsWith(val)) {
      bestDisallow = Math.max(bestDisallow, val.length);
    }
  }

  if (bestDisallow === -1) return true;
  return bestAllow >= bestDisallow;
}

export async function checkRobotsAllowed(url: URL, fetchFn: typeof fetch): Promise<boolean> {
  const cached = ROBOTS_CACHE.get(url.origin);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.text === null ? true : isPathAllowedByRobots(cached.text, url.pathname);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetchFn(`${url.origin}/robots.txt`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      ROBOTS_CACHE.set(url.origin, { expiresAt: Date.now() + ROBOTS_TTL_MS, text: null });
      return true;
    }
    const text = await res.text();
    ROBOTS_CACHE.set(url.origin, { expiresAt: Date.now() + ROBOTS_TTL_MS, text });
    return isPathAllowedByRobots(text, url.pathname);
  } catch {
    clearTimeout(timer);
    return true;
  }
}
