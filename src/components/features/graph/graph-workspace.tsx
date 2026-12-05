'use client';

import * as React from 'react';
import { Surface, Badge, Chip, NavyPill } from '@/components/glass';
import { ForceGraphExplorer } from './force-graph-explorer';
import { WarmPathFinder } from './warm-path-finder';
import type { OrgGraphProjection, WarmPathMatch } from '@/lib/graph';

interface NamedQuerySummary {
  name: string;
  description: string;
}

const NAMED_QUERIES: NamedQuerySummary[] = [
  { name: 'warm_paths', description: 'Find shared employer or school bridges to target companies' },
  { name: 'neighbourhood', description: 'Inspect 1-2 hop neighbourhood around a company or person' },
  { name: 'job_req_evaluations', description: 'List job requisitions and ICP match evaluations' },
  { name: 'displacement', description: 'Identify competitor relationships and displacement angles' },
  { name: 'pipeline_edges', description: 'Trace outreach and reply edges across the pipeline' },
];

export interface GraphWorkspaceProps {
  projection: OrgGraphProjection;
  founderId: string | null;
  neo4jConfigured: boolean;
  companies: Array<{ id: string; name: string }>;
  initialPaths?: WarmPathMatch[];
}

function countNodes(p: OrgGraphProjection): number {
  return (
    p.products.length +
    p.companies.length +
    p.people.length +
    p.competitors.length +
    p.signals.length +
    p.schools.length
  );
}

function countEdges(p: OrgGraphProjection): number {
  return (
    p.worksAt.length +
    p.previouslyEmployedAt.length +
    p.competesWith.length +
    p.matchedTo.length +
    p.hasSignal.length +
    p.studiedAt.length
  );
}

export function GraphWorkspace({
  projection,
  founderId,
  neo4jConfigured,
  companies,
  initialPaths = [],
}: GraphWorkspaceProps) {
  const [highlightedCompanyId, setHighlightedCompanyId] = React.useState<string | null>(null);
  const [highlightedPersonIds, setHighlightedPersonIds] = React.useState<Set<string>>(new Set());
  const [rebuildMessage, setRebuildMessage] = React.useState<string | null>(null);
  const [rebuilding, setRebuilding] = React.useState(false);

  function handlePathsFound(companyId: string, paths: WarmPathMatch[]) {
    setHighlightedCompanyId(companyId);
    setHighlightedPersonIds(new Set(paths.map((p) => p.personId)));
  }

  async function handleRebuild() {
    setRebuilding(true);
    setRebuildMessage(null);
    try {
      const res = await fetch('/api/graph/rebuild', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setRebuildMessage(data?.error?.message ?? 'Rebuild failed.');
      } else if (data?.status === 'NOT_CONFIGURED') {
        setRebuildMessage('Neo4j is not configured; using Postgres projection.');
      } else {
        setRebuildMessage('Graph rebuild completed.');
      }
    } catch {
      setRebuildMessage('Network error while rebuilding graph.');
    } finally {
      setRebuilding(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={neo4jConfigured ? 'ok' : 'warn'}>
            {neo4jConfigured ? 'Neo4j Connected' : 'Postgres Projection'}
          </Badge>
          <Chip>{countNodes(projection)} nodes</Chip>
          <Chip>{countEdges(projection)} edges</Chip>
        </div>
        <div className="flex items-center gap-3">
          {rebuildMessage ? (
            <span className="text-xs text-[var(--text-secondary)]">{rebuildMessage}</span>
          ) : null}
          <NavyPill
            type="button"
            size="sm"
            onClick={handleRebuild}
            disabled={rebuilding}
          >
            {rebuilding ? 'Rebuilding…' : 'Rebuild Graph'}
          </NavyPill>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ForceGraphExplorer
            projection={projection}
            highlightedPersonIds={highlightedPersonIds}
            highlightedCompanyId={highlightedCompanyId}
          />
        </div>

        <div className="space-y-6 lg:col-span-4">
          <WarmPathFinder
            founderId={founderId}
            companies={companies}
            initialPaths={initialPaths}
            onPathsFound={handlePathsFound}
          />

          <Surface className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-[var(--text-primary)]">
                Saved Named Queries
              </h2>
              <Badge tone="info">Read-Only</Badge>
            </div>
            <ul className="space-y-2">
              {NAMED_QUERIES.map((q) => (
                <li
                  key={q.name}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-2.5"
                >
                  <div className="text-xs font-medium text-[var(--text-primary)]">{q.name}</div>
                  <div className="text-xs text-[var(--text-secondary)]">{q.description}</div>
                </li>
              ))}
            </ul>
          </Surface>
        </div>
      </div>
    </div>
  );
}
