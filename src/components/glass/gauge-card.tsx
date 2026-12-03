import { Badge } from '@/components/glass/badge';
import { Surface } from '@/components/glass/surface';
import { cn } from '@/lib/cn';

export interface GaugeCardProps {
  title: string;
  subtitle?: string;
  value: number;
  max: number;
  displayValue: string;
  deltaLabel?: string;
  className?: string;
}

export interface GaugeArcMetrics {
  ratio: number;
  arcLength: number;
  dashOffset: number;
}

const RADIUS = 82;
const SEMI_CIRCUMFERENCE = Math.PI * RADIUS;

/** Computes clamped [0, 1] ratio and SVG dash metrics for a semi-circular gauge. */
export function computeGaugeArc(value: number, max: number): GaugeArcMetrics {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const safeVal = Number.isFinite(value) ? value : 0;
  const ratio = Math.max(0, Math.min(1, safeVal / safeMax));
  const arcLength = Number(SEMI_CIRCUMFERENCE.toFixed(2));
  const dashOffset = Number((arcLength * (1 - ratio)).toFixed(2));
  return { ratio, arcLength, dashOffset };
}

/** Semi-circular SVG gauge card with optional navy delta pill and light headline numeral. */
export function GaugeCard({
  title,
  subtitle,
  value,
  max,
  displayValue,
  deltaLabel,
  className,
}: GaugeCardProps) {
  const arc = computeGaugeArc(value, max);
  const pathD = `M ${100 - RADIUS} 100 A ${RADIUS} ${RADIUS} 0 0 1 ${100 + RADIUS} 100`;

  return (
    <Surface className={cn('p-[var(--s-6)]', className)}>
      <div>
        <h2 className="type-card-title">{title}</h2>
        {subtitle ? <p className="type-sublabel">{subtitle}</p> : null}
      </div>

      <div className="relative mt-[var(--s-4)] flex flex-col items-center">
        {deltaLabel ? (
          <div className="mb-1">
            <Badge tone="navy">{deltaLabel}</Badge>
          </div>
        ) : null}

        <svg
          viewBox="0 0 200 112"
          role="img"
          aria-label={`${title}: ${displayValue}`}
          className="h-[112px] w-[200px] overflow-visible"
        >
          <path d={pathD} fill="none" stroke="var(--ink-200)" strokeWidth="2" />
          <path
            d={pathD}
            fill="none"
            stroke="var(--ink-900)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={arc.arcLength}
            strokeDashoffset={arc.dashOffset}
          />
        </svg>

        <p className="-mt-9 type-gauge tnum">{displayValue}</p>
      </div>
    </Surface>
  );
}
