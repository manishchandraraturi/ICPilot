'use client';

import * as Popover from '@radix-ui/react-popover';
import { ChevronDown } from 'lucide-react';
import { Badge } from '@/components/glass/badge';
import { Chip } from '@/components/glass/chip';
import { cn } from '@/lib/cn';

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterGroup {
  id: string;
  label: string;
  options: FilterOption[];
}

export interface FilterChipsProps {
  groups: FilterGroup[];
  selected: Record<string, string[]>;
  onChange: (groupId: string, values: string[]) => void;
  className?: string;
}

/** Row of glass filter chips with accessible Radix Popover multi-select menus. */
export function FilterChips({ groups, selected, onChange, className }: FilterChipsProps) {
  const toggleOption = (groupId: string, value: string, current: string[]) => {
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    onChange(groupId, next);
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      {groups.map((group) => {
        const activeValues = selected[group.id] ?? [];
        const count = activeValues.length;

        return (
          <Popover.Root key={group.id}>
            <Popover.Trigger asChild>
              <Chip
                asButton
                active={count > 0}
                trailing={
                  <span className="inline-flex items-center gap-1.5">
                    {count > 0 ? <Badge>{count}</Badge> : null}
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-600)]" aria-hidden="true" />
                  </span>
                }
              >
                {group.label}
              </Chip>
            </Popover.Trigger>

            <Popover.Portal>
              <Popover.Content
                sideOffset={8}
                align="start"
                className="glass-solid z-50 w-56 rounded-[var(--r-callout)] p-[var(--s-3)] shadow-[var(--shadow-float)] focus:outline-none"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="type-table-header">{group.label}</span>
                  {count > 0 ? (
                    <button
                      type="button"
                      onClick={() => onChange(group.id, [])}
                      className="focus-ring cursor-pointer rounded px-1.5 py-0.5 text-[12px] text-[var(--ink-600)] hover:text-[var(--ink-900)]"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  {group.options.map((option) => {
                    const checked = activeValues.includes(option.value);
                    return (
                      <label
                        key={option.value}
                        className="flex cursor-pointer items-center gap-2 rounded-[8px] px-1.5 py-1 text-[13px] text-[var(--ink-900)] hover:bg-[var(--glass-2)]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOption(group.id, option.value, activeValues)}
                          className="h-3.5 w-3.5 accent-[var(--ink-900)]"
                        />
                        <span>{option.label}</span>
                      </label>
                    );
                  })}
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        );
      })}
    </div>
  );
}
