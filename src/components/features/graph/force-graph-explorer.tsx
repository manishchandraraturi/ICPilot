'use client';

import { useMemo, useState } from 'react';
import { Badge, Surface } from '@/components/glass';
import type { OrgGraphProjection } from '@/lib/graph/sync';

export type GraphNodeLabel = 'Product' | 'Company' | 'Person' | 'Competitor' | 'Signal' | 'School';

interface PositionedNode {
  id: string;
  label: GraphNodeLabel;
  displayName: string;
  x: number;
  y: number;
  props: Record<string, unknown>;
}

interface PositionedEdge {
  id: string;
  relType: string;
  from: PositionedNode;
  to: PositionedNode;
}

export interface ForceGraphExplorerProps {
  projection: OrgGraphProjection;
  highlightedPersonIds?: ReadonlySet<string>;
  highlightedCompanyId?: string | null;
}

const ALL_LABELS: readonly GraphNodeLabel[] = [
  'Product',
  'Company',
  'Person',
  'Competitor',
  'Signal',
  'School',
];

function orbitPositions(
  items: Array<{ id: string; props: Record<string, unknown> }>,
  label: GraphNodeLabel,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  offsetRad: number,
): PositionedNode[] {
  return items.map((item, idx) => {
    const angle = offsetRad + (2 * Math.PI * idx) / Math.max(1, items.length);
    const displayName = String(
      item.props.name ?? item.props.full_name ?? item.props.title ?? item.id,
    );
    return {
      id: item.id,
      label,
      displayName,
      x: Math.round(cx + rx * Math.cos(angle)),
      y: Math.round(cy + ry * Math.sin(angle)),
      props: item.props,
    };
  });
}

export function ForceGraphExplorer({
  projection,
  highlightedPersonIds,
  highlightedCompanyId,
}: ForceGraphExplorerProps) {
  const [activeLabels, setActiveLabels] = useState<Set<GraphNodeLabel>>(new Set(ALL_LABELS));
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { nodes, edges } = useMemo(() => {
    const cx = 420;
    const cy = 230;
    const allNodes: PositionedNode[] = [
      ...orbitPositions(projection.products, 'Product', cx, cy, 0, 0, 0),
      ...orbitPositions(projection.companies, 'Company', cx, cy, 175, 115, 0.2),
      ...orbitPositions(projection.competitors, 'Competitor', cx, cy, 185, 125, 2.3),
      ...orbitPositions(projection.people, 'Person', cx, cy, 300, 175, 0.6),
      ...orbitPositions(projection.signals, 'Signal', cx, cy, 320, 185, 1.8),
      ...orbitPositions(projection.schools, 'School', cx, cy, 340, 195, 3.6),
    ].filter((n) => activeLabels.has(n.label));

    const byId = new Map(allNodes.map((n) => [n.id, n]));
    const rawEdges: Array<{ fromId: string; toId: string; relType: string }> = [
      ...projection.worksAt.map((e) => ({ fromId: e.fromId, toId: e.toId, relType: 'works_at' })),
      ...projection.previouslyEmployedAt.map((e) => ({
        fromId: e.fromId,
        toId: e.toId,
        relType: 'previously_employed_at',
      })),
      ...projection.studiedAt.map((e) => ({ fromId: e.fromId, toId: e.toId, relType: 'studied_at' })),
      ...projection.competesWith.map((e) => ({
        fromId: e.fromId,
        toId: e.toId,
        relType: 'competes_with',
      })),
      ...projection.matchedTo.map((e) => ({
        fromId: e.fromId,
        toId: e.toId,
        relType: 'matched_to',
      })),
      ...projection.hasSignal.map((e) => ({
        fromId: e.fromId,
        toId: e.toId,
        relType: 'has_signal',
      })),
    ];

    const visibleEdges: PositionedEdge[] = [];
    rawEdges.forEach((e, idx) => {
      const from = byId.get(e.fromId);
      const to = byId.get(e.toId);
      if (from && to) {
        visibleEdges.push({ id: `${e.relType}-${idx}`, relType: e.relType, from, to });
      }
    });

    return { nodes: allNodes, edges: visibleEdges };
  }, [projection, activeLabels]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? nodes[0] ?? null,
    [nodes, selectedId],
  );

  function toggleLabel(label: GraphNodeLabel) {
    const next = new Set(activeLabels);
    if (next.has(label)) {
      if (next.size > 1) next.delete(label);
    } else {
      next.add(label);
    }
    setActiveLabels(next);
  }

  return (
    <Surface className="space-y-[var(--s-3)] p-[var(--s-4)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-medium text-[var(--ink-900)]">Graph Explorer</h2>
        <div className="flex flex-wrap gap-1.5">
          {ALL_LABELS.map((lbl) => (
            <button
              key={lbl}
              type="button"
              onClick={() => toggleLabel(lbl)}
              className={`rounded-[var(--r-pill)] border px-2.5 py-0.5 text-[11px] ${
                activeLabels.has(lbl)
                  ? 'border-[var(--ink-900)] bg-[var(--ink-900)] text-[var(--ink-on-navy)]'
                  : 'border-[var(--border)] text-[var(--ink-600)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)]">
        <svg
          viewBox="0 0 840 460"
          role="img"
          aria-label="Knowledge graph explorer"
          className="h-[360px] w-full"
        >
          {edges.map((edge) => (
            <g key={edge.id}>
              <line
                x1={edge.from.x}
                y1={edge.from.y}
                x2={edge.to.x}
                y2={edge.to.y}
                stroke="currentColor"
                strokeOpacity={0.25}
                strokeWidth={1.5}
              />
              <text
                x={(edge.from.x + edge.to.x) / 2}
                y={(edge.from.y + edge.to.y) / 2 - 4}
                textAnchor="middle"
                fontSize={9}
                fill="currentColor"
                fillOpacity={0.6}
              >
                {edge.relType}
              </text>
            </g>
          ))}

          {nodes.map((node) => {
            const isHighlighted =
              highlightedCompanyId === node.id || Boolean(highlightedPersonIds?.has(node.id));
            const isSelected = selectedNode?.id === node.id;
            return (
              <g
                key={node.id}
                onClick={() => setSelectedId(node.id)}
                className="cursor-pointer"
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isHighlighted || isSelected ? 16 : 12}
                  fill="currentColor"
                  fillOpacity={isHighlighted ? 0.9 : 0.14}
                  stroke="currentColor"
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
                <text
                  x={node.x}
                  y={node.y + 24}
                  textAnchor="middle"
                  fontSize={10}
                  fill="currentColor"
                >
                  {node.displayName.slice(0, 22)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {selectedNode ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--r-md)] border border-[var(--border)] px-3 py-2 text-[12px]">
          <div className="flex items-center gap-2">
            <Badge>{selectedNode.label}</Badge>
            <span className="font-medium text-[var(--ink-900)]">{selectedNode.displayName}</span>
          </div>
          <span className="text-[11px] text-[var(--ink-600)]">id: {selectedNode.id}</span>
        </div>
      ) : null}
    </Surface>
  );
}
