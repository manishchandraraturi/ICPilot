'use client';

import { useDroppable } from '@dnd-kit/core';
import { cn } from '@/lib/cn';

export interface DropZoneProps {
  id: string;
  label?: string;
  activeLabel?: string;
  className?: string;
}

/** Dashed drop zone for saving dragged filter chips as segments. */
export function DropZone({
  id,
  label = 'Drag a segment here (or any other component)',
  activeLabel = 'Release to save segment',
  className,
}: DropZoneProps) {
  const { isOver, setNodeRef } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      aria-label={label}
      className={cn(
        'flex min-h-[110px] flex-1 items-center justify-center rounded-[24px] border-[1.5px] border-dashed px-[var(--s-4)] text-center text-[13px] transition-colors',
        isOver
          ? 'glass-solid border-[var(--ink-900)] text-[var(--ink-900)]'
          : 'border-[var(--ink-200)] text-[var(--ink-600)]',
        className,
      )}
    >
      <span>{isOver ? activeLabel : label}</span>
    </div>
  );
}
