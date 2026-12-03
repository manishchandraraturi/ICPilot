'use client';

import { useId, useState } from 'react';
import {
  computeBandChartGeometry,
  type BandPoint,
} from '@/components/glass/band-chart-geometry';
import { Callout } from '@/components/glass/callout';
import { Surface } from '@/components/glass/surface';
import { cn } from '@/lib/cn';

export interface BandChartProps {
  title?: string;
  subtitle?: string;
  points: BandPoint[];
  upperLabel?: string;
  lowerLabel?: string;
  callout?: { metric: string; caption: string };
  formatValue?: (n: number) => string;
  className?: string;
}

/** Plain-SVG hatched band chart with dotted upper/lower series and accessible data table. */
export function BandChart({
  title,
  subtitle,
  points,
  upperLabel = 'Upper series',
  lowerLabel = 'Lower series',
  callout,
  formatValue = (n) => n.toLocaleString('en-US'),
  className,
}: BandChartProps) {
  const patternId = useId();
  const [calloutDismissed, setCalloutDismissed] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const geo = computeBandChartGeometry(points);
  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] : undefined;

  return (
    <Surface className={cn('relative p-[var(--s-6)]', className)}>
      {title || subtitle ? (
        <div className="mb-[var(--s-4)]">
          {title ? <h2 className="type-card-title">{title}</h2> : null}
          {subtitle ? <p className="type-sublabel">{subtitle}</p> : null}
        </div>
      ) : null}

      {points.length === 0 ? (
        <div className="flex h-[220px] items-center justify-center type-sublabel">
          No chart data available.
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${geo.width} ${geo.height}`}
            role="img"
            aria-label={title ?? 'Band chart'}
            className="h-[220px] w-full overflow-visible"
          >
            <defs>
              <pattern
                id={patternId}
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line x1="0" y1="0" x2="0" y2="6" stroke="var(--chart-hatch)" strokeWidth="1" />
              </pattern>
            </defs>

            {geo.columnBands.map((col, idx) =>
              col.alt ? (
                <rect
                  key={idx}
                  x={col.x}
                  y={16}
                  width={col.width}
                  height={geo.height - 44}
                  fill="var(--ink-on-navy)"
                  fillOpacity="0.08"
                />
              ) : null,
            )}

            {geo.ticks.map((tick) => {
              const y = 16 + (geo.height - 44) - (tick / geo.maxY) * (geo.height - 44);
              return (
                <g key={tick}>
                  <line
                    x1={16}
                    x2={geo.width - 56}
                    y1={y}
                    y2={y}
                    stroke="var(--chart-grid)"
                    strokeWidth="1"
                    strokeDasharray="6 8"
                  />
                  <text
                    x={geo.width - 48}
                    y={y + 4}
                    className="fill-[var(--ink-600)] text-[12px] tnum"
                  >
                    {formatValue(tick)}
                  </text>
                </g>
              );
            })}

            <polygon points={geo.bandPolygonPoints} fill={`url(#${patternId})`} />

            {geo.upperPoints.map((pt, idx) => (
              <circle
                key={`u-${pt.label}-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r="3.5"
                fill="var(--chart-dot-dark)"
                tabIndex={0}
                aria-label={`${pt.label} ${upperLabel}: ${formatValue(pt.value)}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
              />
            ))}

            {geo.lowerPoints.map((pt, idx) => (
              <g key={`l-${pt.label}-${idx}`}>
                <circle cx={pt.x} cy={pt.y} r="3.5" fill="var(--chart-dot-grey)" />
                <text
                  x={pt.x}
                  y={geo.height - 6}
                  textAnchor="middle"
                  className="fill-[var(--ink-600)] text-[12px]"
                >
                  {pt.label}
                </text>
              </g>
            ))}
          </svg>

          {hoveredPoint ? (
            <div className="glass-solid pointer-events-none absolute left-4 top-2 z-20 rounded-[var(--r-callout)] px-3 py-2 text-[12px]">
              <p className="font-medium text-[var(--ink-900)]">{hoveredPoint.label}</p>
              <p className="text-[var(--ink-600)] tnum">
                {upperLabel}: {formatValue(hoveredPoint.upper)}
              </p>
              <p className="text-[var(--ink-600)] tnum">
                {lowerLabel}: {formatValue(hoveredPoint.lower)}
              </p>
            </div>
          ) : null}

          {callout && !calloutDismissed ? (
            <Callout
              metric={callout.metric}
              caption={callout.caption}
              onClose={() => setCalloutDismissed(true)}
              className="absolute right-12 top-4 z-10 w-[200px]"
            />
          ) : null}
        </div>
      )}

      <table className="sr-only">
        <caption>{title ?? 'Band chart data'}</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>{upperLabel}</th>
            <th>{lowerLabel}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((pt) => (
            <tr key={pt.label}>
              <td>{pt.label}</td>
              <td>{formatValue(pt.upper)}</td>
              <td>{formatValue(pt.lower)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Surface>
  );
}
