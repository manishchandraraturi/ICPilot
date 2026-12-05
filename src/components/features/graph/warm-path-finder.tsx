'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, NavyPill, Surface } from '@/components/glass';
import type { WarmPathMatch } from '@/lib/graph/queries';

export interface WarmPathFinderProps {
  founderId: string | null;
  companies: Array<{ id: string; name: string }>;
  initialPaths?: WarmPathMatch[];
  onPathsFound?: (companyId: string, paths: WarmPathMatch[]) => void;
}

export function WarmPathFinder({
  founderId,
  companies,
  initialPaths = [],
  onPathsFound,
}: WarmPathFinderProps) {
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [paths, setPaths] = useState<WarmPathMatch[]>(initialPaths);
  const [searched, setSearched] = useState(initialPaths.length > 0);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handleFind() {
    if (!founderId || !companyId) return;
    setLoading(true);
    setErrorText(null);
    try {
      const res = await fetch('/api/graph/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'warm_paths',
          params: { founderId, companyId },
        }),
      });
      const json = (await res.json()) as {
        data?: { rows: WarmPathMatch[] };
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorText(json.error?.message ?? 'Failed to query warm paths');
        return;
      }
      const found = json.data?.rows ?? [];
      setPaths(found);
      setSearched(true);
      onPathsFound?.(companyId, found);
    } catch {
      setErrorText('Network error while querying warm paths');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Surface className="space-y-[var(--s-3)] p-[var(--s-4)]">
      <h2 className="text-[15px] font-medium text-[var(--ink-900)]">Warm-Intro Path Finder</h2>

      {!founderId ? (
        <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--border)] p-3 text-[12px]">
          <p className="text-[var(--ink-700)]">
            Configure your Founder Profile (past employers &amp; schools) to discover warm paths.
          </p>
          <Link href="/settings" className="font-medium text-[var(--ink-900)] underline">
            Configure Founder Profile
          </Link>
        </div>
      ) : (
        <div className="space-y-[var(--s-3)]">
          <label className="block space-y-1 text-[12px]">
            <span className="text-[var(--ink-600)]">Target Account</span>
            <select
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              disabled={loading || companies.length === 0}
              className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-1.5 text-[var(--ink-900)]"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <NavyPill
            type="button"
            onClick={() => void handleFind()}
            disabled={loading || !companyId}
          >
            {loading ? 'Searching...' : 'Find Warm Path'}
          </NavyPill>
        </div>
      )}

      {errorText ? <p className="text-[12px] text-[var(--danger)]">{errorText}</p> : null}

      {searched && paths.length === 0 ? (
        <p className="rounded-[var(--r-md)] border border-[var(--border)] p-3 text-[12px] text-[var(--ink-600)]">
          No warm path found in public data.
        </p>
      ) : null}

      {paths.length > 0 ? (
        <ul className="space-y-[var(--s-2)]">
          {paths.map((p, idx) => (
            <li
              key={`${p.personId}-${idx}`}
              className="rounded-[var(--r-md)] border border-[var(--border)] p-3 text-[12px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[var(--ink-900)]">{p.person}</span>
                <Badge>{p.sharedType}</Badge>
              </div>
              {p.title ? <p className="text-[11px] text-[var(--ink-600)]">{p.title}</p> : null}
              <p className="mt-1 text-[11px] text-[var(--ink-700)]">
                Shared {p.sharedType}: {p.sharedName}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </Surface>
  );
}
