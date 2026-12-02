import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type SurfaceVariant = 'card' | 'tile' | 'solid';

export interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  variant?: SurfaceVariant;
  interactive?: boolean;
  as?: 'div' | 'section' | 'article' | 'aside';
  children: ReactNode;
}

const VARIANT_CLASS: Record<SurfaceVariant, string> = {
  card: 'glass',
  tile: 'glass-tile',
  solid: 'glass-solid rounded-[var(--r-card)]',
};

/** Translucent glass container using design.md surface tokens. */
export function Surface({
  variant = 'card',
  interactive = false,
  as = 'div',
  className,
  children,
  ...rest
}: SurfaceProps) {
  const Tag = as;
  return (
    <Tag className={cn(VARIANT_CLASS[variant], interactive && 'glass-interactive', className)} {...rest}>
      {children}
    </Tag>
  );
}
