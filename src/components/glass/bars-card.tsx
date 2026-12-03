'use client';

import { useState } from 'react';
import { Callout } from '@/components/glass/callout';
import { Surface } from '@/components/glass/surface';
import { cn } from '@/lib/cn';

export interface BarItem {
  label: string;
  value: number;
}

export interface BarsCardProps {
  title: string;
  subtitle?: string;
  items: BarItem[];
  callout?: { metric: string; caption: string };
  formatTick?: (n: number) => string;
  className?: string;
}

export interface ComputedBar {
  label: string;
  value: number;
  x: number;
  y: number;
  height: number;
  alt: boolean;
}

export interface BarMetricsResult {
  width: number;
  height: number;
  maxY: number;
  ticks: number[];
  bars: ComputedBar[];
}

/** Computes safe SVG coordinates for 6px-wide vertical bars. */
export function computeBarMetrics(
  items: BarItem[],
  dims?: { width?: number; height?: number },
): BarMetricsResult {
  const width = dims?.width ?? 340;
  const height = dims?.height ?? 140;
  const padLeft = 44;
  const padTop = 12;
  const padBottom = 16;

  if (items.length === 0) {
    return { width, height, maxY: 1, ticks: [0], bars: [] };
  }

  const rawMax = Math.max(...items.map((item) => (Number.isFinite(item.value) ? item.value : 0)), 0);
  const maxY = rawMax > 0 ? rawMax : 1;
  const ticks = [Math.round(maxY), Math.round(maxY * 0.5)];
  const plotH = Math.max(1, height - padTop - padBottom);
  const gap = 26;

  const bars: ComputedBar[] = items.map((item, idx) => {
    const safeVal = Math.max(0, Number.isFinite(item.value) ? item.value : 0);
    const barHeight = Number(((safeVal / maxY) * plotH).toFixed(2));
    const y = Number((padTop + plotH - barHeight).toFixed(2));
    const x = padLeft + idx * gap;
    return { label: item.label, value: item.value, x, y, height: barHeight, alt: idx % 2 === 1 };
  });

  return { width, height, maxY, ticks, bars };
}

/** Thin 6px vertical bar chart card with optional overlapping glass callout. */
export function BarsCard({
  title,
  subtitle,
  items,
  callout,
  formatTick = (n) => n.toLocaleString('en-US'),
  className,
}: BarsCardProps) {
  const [calloutDismissed, setCalloutDismissed] = useState(false);
  const metrics = computeBarMetrics(items);

  return (
    <Surface className={cn('relative p-[var(--s-6)]', className)}>
      <div className="mb-[var(--s-4)]">
        <h2 className="type-card-title">{title}</h2>
        {subtitle ? <p className="type-sublabel">{subtitle}</p> : null}
      </div>

      {items.length === 0 ? (
        <div className="flex h-[140px] items-center justify-center type-sublabel">
          No bar data available.
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${metrics.width} ${metrics.height}`}
            role="img"
            aria-label={title}
            className="h-[140px] w-full overflow-visible"
          >
            {metrics.ticks.map((tick) => {
              const y = 12 + (metrics.height - 28) - (tick / metrics.maxY) * (metrics.height - 28);
              return (
                <text key={tick} x={0} y={y + 4} className="fill-[var(--ink-600)] text-[12px] tnum">
                  {formatTick(tick)}
                </text>
              );
            })}

            {metrics.bars.map((bar) => (
              <rect
                key={bar.label}
                x={bar.x}
                y={bar.y}
                width="6"
                height={Math.max(2, bar.height)}
                rx="3"
                fill="var(--ink-900)"
                fillOpacity={bar.alt ? '0.45' : '1'}
              />
            ))}
          </svg>

          {callout && !calloutDismissed ? (
            <Callout
              metric={callout.metric}
              caption={callout.caption}
              onClose={() => setCalloutDismissed(true)}
              className="absolute right-0 top-0 z-10 w-[190px]"
            />
          ) : null}
        </div>
      )}

      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {items.map((item) => (
            <tr key={item.label}>
              <td>{item.label}</td>
              <td>{formatTick(item.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Surface>
  );
}
