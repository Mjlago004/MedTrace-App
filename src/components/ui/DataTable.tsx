import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from './Button';

export type SortDirection = 'asc' | 'desc';

export interface Column<T> {
  id: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** Return a comparable primitive to make the column sortable. */
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'right';
  /** Hidden below the given breakpoint to keep dense tables readable. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
  width?: string;
  srOnlyHeader?: boolean;
}

export interface DataTableProps<T> {
  rows: readonly T[];
  columns: readonly Column<T>[];
  rowKey: (row: T) => string;
  /** Makes rows activatable by click *and* keyboard. */
  onRowActivate?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  empty?: React.ReactNode;
  caption?: string;
  pageSize?: number;
  initialSort?: { columnId: string; direction: SortDirection };
  /** Announced to assistive tech and shown in the footer. */
  totalLabel?: (count: number) => string;
}

const HIDE_BELOW: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
};

/**
 * Sortable, paginated, keyboard-navigable table.
 *
 * The original register rendered every worker on one page inside a clickable
 * `<tr>` with no keyboard path and no sorting — fine for six seed rows, but the
 * importer can add thousands in a single commit.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowActivate,
  rowClassName,
  empty,
  caption,
  pageSize = 25,
  initialSort,
  totalLabel,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<{ columnId: string; direction: SortDirection } | null>(
    initialSort ?? null,
  );
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((c) => c.id === sort.columnId);
    if (!column?.sortValue) return rows;
    const factor = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = column.sortValue!(a);
      const bv = column.sortValue!(b);
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * factor;
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * factor;
    });
  }, [columns, rows, sort]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = useMemo(
    () => sorted.slice(safePage * pageSize, safePage * pageSize + pageSize),
    [pageSize, safePage, sorted],
  );

  // Filtering can shrink the row count below the current page. Clamp in an
  // effect rather than during render — a render-phase setState is a side effect
  // React is entitled to discard or double-invoke.
  useEffect(() => {
    if (safePage !== page) setPage(safePage);
  }, [page, safePage]);

  const toggleSort = (columnId: string) => {
    setPage(0);
    setSort((prev) => {
      if (prev?.columnId !== columnId) return { columnId, direction: 'asc' };
      if (prev.direction === 'asc') return { columnId, direction: 'desc' };
      return null;
    });
  };

  if (rows.length === 0) {
    return <div className="p-4">{empty}</div>;
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line bg-surface-sunken">
              {columns.map((column) => {
                const isSorted = sort?.columnId === column.id;
                const sortable = Boolean(column.sortValue);
                return (
                  <th
                    key={column.id}
                    scope="col"
                    style={column.width ? { width: column.width } : undefined}
                    aria-sort={
                      isSorted
                        ? sort!.direction === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : sortable
                          ? 'none'
                          : undefined
                    }
                    className={cn(
                      'px-4 py-2.5 text-2xs font-semibold tracking-wide text-ink-muted uppercase',
                      column.align === 'right' && 'text-right',
                      column.hideBelow && HIDE_BELOW[column.hideBelow],
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.id)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded transition-colors hover:text-ink',
                          column.align === 'right' && 'flex-row-reverse',
                        )}
                      >
                        <span className={cn(column.srOnlyHeader && 'sr-only')}>{column.header}</span>
                        {isSorted ? (
                          sort!.direction === 'asc' ? (
                            <ArrowUp className="size-3" aria-hidden />
                          ) : (
                            <ArrowDown className="size-3" aria-hidden />
                          )
                        ) : (
                          <ChevronsUpDown className="size-3 opacity-40" aria-hidden />
                        )}
                      </button>
                    ) : (
                      <span className={cn(column.srOnlyHeader && 'sr-only')}>{column.header}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-line">
            {visible.map((row) => {
              const interactive = Boolean(onRowActivate);
              return (
                <tr
                  key={rowKey(row)}
                  tabIndex={interactive ? 0 : undefined}
                  role={interactive ? 'button' : undefined}
                  onClick={interactive ? () => onRowActivate!(row) : undefined}
                  onKeyDown={
                    interactive
                      ? (event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onRowActivate!(row);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    'group transition-colors duration-100',
                    interactive &&
                      'cursor-pointer hover:bg-brand-50/50 focus-visible:bg-brand-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500',
                    rowClassName?.(row),
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={cn(
                        'px-4 py-3 align-middle text-ink-soft',
                        column.align === 'right' && 'text-right',
                        column.hideBelow && HIDE_BELOW[column.hideBelow],
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {(pageCount > 1 || totalLabel) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <p className="text-xs text-ink-muted" aria-live="polite">
            {totalLabel
              ? totalLabel(sorted.length)
              : `${sorted.length} record${sorted.length === 1 ? '' : 's'}`}
            {pageCount > 1 && (
              <>
                {' · '}
                <span className="font-medium text-ink-soft">
                  page {safePage + 1} of {pageCount}
                </span>
              </>
            )}
          </p>

          {pageCount > 1 && (
            <nav className="flex items-center gap-1.5" aria-label="Pagination">
              <Button
                variant="secondary"
                size="sm"
                icon={<ChevronLeft />}
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                iconRight={<ChevronRight />}
                disabled={safePage >= pageCount - 1}
                onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              >
                Next
              </Button>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
