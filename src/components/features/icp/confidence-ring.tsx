'use client';

export interface ConfidenceRingProps {
  confidence: number;
  size?: number;
}

export function ConfidenceRing({ confidence, size = 40 }: ConfidenceRingProps) {
  const safe = Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0;
  const strokeWidth = 3;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safe);

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`Confidence ${safe.toFixed(2)}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--ink-200)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--ink-900)"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </svg>
      <span className="tnum absolute text-[10px] font-medium text-[var(--ink-900)]">
        {safe.toFixed(2)}
      </span>
    </div>
  );
}
