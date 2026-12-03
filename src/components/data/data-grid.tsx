'use client';

import { flexRender, type RowData, type SortingState } from '@tanstack/react-table';
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { EmptyState, ErrorState, GlassSkeleton, Surface } from '@/components/glass';
import { cn } from '@/lib/cn';

export interface DataGridColumnMeta {
  align?: 'left' | 'right';
}

export interface DataGridProps<TData extends RowData> {
  data: TData[];
  columns: LegacyColumnDef<TData, unknown>[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyMessage?: string;
  virtualizeThreshold?: number;
  className?: string;
}

/** Dense 40px-row spreadsheet grid inside a single glass card, virtualized above 200 rows. */
export function DataGrid<TData extends RowData>({
  data,
  columns,
  loading = false,
  error = null,
  onRetry,
  emptyMessage = 'No records match the current view.',
  virtualizeThreshold = 200,
  className,
}: DataGridProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const table = useLegacyTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;
  const isVirtualized = data.length > virtualizeThreshold;

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    overscan: 8,
    enabled: isVirtualized,
  });

  if (loading) {
    return <GlassSkeleton variant="rows" lines={6} className={className} />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} className={className} />;
  }

  if (data.length === 0) {
    return <EmptyState message={emptyMessage} className={className} />;
  }

  const virtualItems = isVirtualized ? virtualizer.getVirtualItems() : null;

  return (
    <Surface className={cn('overflow-hidden p-0', className)}>
      <div
        ref={scrollRef}
        className={cn('overflow-x-auto', isVirtualized && 'max-h-[480px] overflow-y-auto')}
      >
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-[var(--glass-3)]">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-[var(--grid-hairline)]">
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta as DataGridColumnMeta | undefined;
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      className={cn(
                        'h-[40px] px-[var(--s-4)] type-table-header',
                        meta?.align === 'right' && 'text-right',
                      )}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="focus-ring inline-flex cursor-pointer items-center gap-1 rounded"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === 'asc' ? (
                            <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          ) : null}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>

          <tbody>
            {isVirtualized && virtualItems ? (
              <>
                {virtualItems.length > 0 && (virtualItems[0]?.start ?? 0) > 0 ? (
                  <tr aria-hidden="true">
                    <td
                      colSpan={columns.length}
                      style={{ height: `${virtualItems[0]?.start ?? 0}px` }}
                    />
                  </tr>
                ) : null}
                {virtualItems.map((vItem) => {
                  const row = rows[vItem.index];
                  if (!row) {
                    return null;
                  }
                  return (
                    <tr key={row.id} className="dense-grid-row">
                      {row.getVisibleCells().map((cell) => {
                        const meta = cell.column.columnDef.meta as DataGridColumnMeta | undefined;
                        return (
                          <td
                            key={cell.id}
                            className={cn(
                              'px-[var(--s-4)] type-table',
                              meta?.align === 'right' && 'text-right tnum',
                            )}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="dense-grid-row">
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta as DataGridColumnMeta | undefined;
                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          'px-[var(--s-4)] type-table',
                          meta?.align === 'right' && 'text-right tnum',
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Surface>
  );
}
