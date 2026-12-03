import { Plus } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface PlusTileProps {
  label?: string;
  onClick?: () => void;
  disabled?: boolean;
  tooltip?: string;
  className?: string;
}

/** Square 88x88 glass-tile button for adding a saved view. */
export function PlusTile({
  label = 'Create saved view',
  onClick,
  disabled = false,
  tooltip,
  className,
}: PlusTileProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={tooltip ?? label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'glass-tile glass-interactive focus-ring inline-flex h-[88px] w-[88px] shrink-0 cursor-pointer items-center justify-center text-[var(--ink-900)] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    >
      <Plus className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
    </button>
  );
}
