import { Surface } from '@/components/glass/surface';
import { cn } from '@/lib/cn';

export interface HeroSubStat {
  label: string;
  value: string;
}

export interface HeroMetricProps {
  title: string;
  subtitle: string;
  metricLabel: string;
  metricValue: string;
  subStats: HeroSubStat[];
  className?: string;
}

/** Hero metric card with light 56px headline numeral and 2x2 sub-stat grid. */
export function HeroMetric({
  title,
  subtitle,
  metricLabel,
  metricValue,
  subStats,
  className,
}: HeroMetricProps) {
  return (
    <Surface className={cn('p-[var(--s-6)]', className)}>
      <div>
        <h2 className="type-card-title">{title}</h2>
        <p className="type-sublabel">{subtitle}</p>
      </div>

      <div className="mt-[var(--s-5)]">
        <p className="type-sublabel">{metricLabel}</p>
        <p className="mt-1 type-hero tnum">{metricValue}</p>
      </div>

      <div className="mt-[var(--s-6)] grid grid-cols-2 gap-x-[var(--s-6)] gap-y-[var(--s-4)]">
        {subStats.slice(0, 4).map((stat) => (
          <div key={stat.label}>
            <p className="type-sublabel">{stat.label}</p>
            <p className="mt-0.5 type-substat tnum">{stat.value}</p>
          </div>
        ))}
      </div>
    </Surface>
  );
}
