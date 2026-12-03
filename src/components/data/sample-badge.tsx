import { Badge } from '@/components/glass';
import { cn } from '@/lib/cn';

export interface SampleBadgeProps {
  isDemo?: boolean;
  className?: string;
}

/** Displays a SAMPLE badge on demo rows so sample data is never confused with real leads. */
export function SampleBadge({ isDemo = false, className }: SampleBadgeProps) {
  if (!isDemo) {
    return null;
  }

  return (
    <Badge tone="warn" aria-label="Sample data" className={cn(className)}>
      SAMPLE
    </Badge>
  );
}
