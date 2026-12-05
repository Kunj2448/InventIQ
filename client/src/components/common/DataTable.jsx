import React, { useState, useRef, useEffect } from 'react';
import { ArrowUpDown, ArrowUp, ArrowDown, Columns3, Check, Rows3 } from 'lucide-react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/Table';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorCard } from '@/components/common/ErrorCard';
import { Pagination } from '@/components/common/Pagination';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

/**
 * Reusable server-driven DataTable for InventIQ 2.0 workspaces.
 */
export function DataTable({
  columns = [],
  data = [],
  getRowId = (row) => row._id,
  loading = false,
  isRefreshing = false,
  error = null,
  onRetry,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  emptyAction,
  sortBy,
  sortOrder,
  onSortChange,
  pagination,
  onPageChange,
  onPageSizeChange,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  bulkToolbar,
  enableColumnVisibility = false,
  hiddenColumns = [],
  onHiddenColumnsChange,
  enableDensityToggle = false,
  density: controlledDensity,
  toolbarExtra,
  onRowClick,
  mobileRenderRow,
  framed = true,
  ariaLabel = 'Data table',
}) {
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [localDensity, setLocalDensity] = useState('comfortable');
  const colMenuRef = useRef(null);

  const density = controlledDensity || localDensity;
  const isCompact = density === 'compact';

  useEffect(() => {
    if (!colMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target)) {
        setColMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setColMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [colMenuOpen]);

  const visibleColumns = columns.filter((col) => !hiddenColumns.includes(col.key));
  const hideableColumns = columns.filter((col) => col.hideable !== false);

  const pageRowIds = data.map(getRowId);
  const allPageSelected =
    selectable && pageRowIds.length > 0 && pageRowIds.every((id) => selectedIds.includes(id));
  const somePageSelected =
    selectable && pageRowIds.some((id) => selectedIds.includes(id)) && !allPageSelected;

  const toggleSelectAllPage = () => {
    if (!onSelectionChange) return;
    if (allPageSelected) {
      onSelectionChange(selectedIds.filter((id) => !pageRowIds.includes(id)));
    } else {
      const merged = Array.from(new Set([...selectedIds, ...pageRowIds]));
      onSelectionChange(merged);
    }
  };

  const toggleSelectRow = (rowId) => {
    if (!onSelectionChange) return;
    if (selectedIds.includes(rowId)) {
      onSelectionChange(selectedIds.filter((id) => id !== rowId));
    } else {
      onSelectionChange([...selectedIds, rowId]);
    }
  };

  const toggleColumn = (key) => {
    if (!onHiddenColumnsChange) return;
    if (hiddenColumns.includes(key)) {
      onHiddenColumnsChange(hiddenColumns.filter((k) => k !== key));
    } else {
      onHiddenColumnsChange([...hiddenColumns, key]);
    }
  };

  if (loading && data.length === 0) {
    return <SkeletonTable rows={6} columns={Math.min(visibleColumns.length || 5, 7)} />;
  }

  if (error && data.length === 0) {
    return <ErrorCard title="Failed to load data" message={error} onRetry={onRetry} />;
  }

  const showMetaBar = selectedIds.length > 0 || enableColumnVisibility || enableDensityToggle || toolbarExtra || isRefreshing;

  return (
    <div className={cn(framed ? 'space-y-2.5' : '')}>
      {showMetaBar && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-2.5',
            !framed && 'px-4 py-2 border-b border-border bg-muted/20'
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && bulkToolbar ? (
              bulkToolbar
            ) : (
              <span className="text-xs text-muted-foreground tabular-nums">
                {pagination?.total !== undefined
                  ? `${pagination.total} ${pagination.total === 1 ? 'record' : 'records'}`
                  : `${data.length} ${data.length === 1 ? 'record' : 'records'}`}
                {isRefreshing && ' · Updating...'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {toolbarExtra}

            {enableDensityToggle && !controlledDensity && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLocalDensity((d) => (d === 'compact' ? 'comfortable' : 'compact'))}
                className="h-8 text-xs hidden sm:inline-flex"
                title={`Switch to ${isCompact ? 'comfortable' : 'compact'} row density`}
              >
                <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isCompact ? 'Compact' : 'Comfortable'}</span>
              </Button>
            )}

            {enableColumnVisibility && hideableColumns.length > 0 && (
              <div ref={colMenuRef} className="relative">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={colMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setColMenuOpen((prev) => !prev)}
                  className="h-8 text-xs"
                >
                  <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Columns</span>
                </Button>

                {colMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Toggle table columns"
                    className="absolute right-0 z-30 mt-1.5 w-48 rounded-[6px] border border-border bg-surface-elevated p-1 shadow-[var(--iq-shadow-md)] animate-fadeIn"
                  >
                    <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Visible columns
                    </p>
                    {hideableColumns.map((col) => {
                      const isVisible = !hiddenColumns.includes(col.key);
                      return (
                        <button
                          key={col.key}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={isVisible}
                          onClick={() => toggleColumn(col.key)}
                          className="w-full flex items-center justify-between px-2 py-1.5 text-xs rounded-[4px] text-foreground hover:bg-surface-hover cursor-pointer"
                        >
                          <span>{col.label}</span>
                          {isVisible && <Check className="h-3.5 w-3.5 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {data.length === 0 ? (
        <div className={cn(framed && 'rounded-[8px] border border-border bg-surface')}>
          <EmptyState
            framed={false}
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
          />
        </div>
      ) : (
        <div
          className={cn(
            'bg-surface overflow-hidden',
            framed && 'rounded-[8px] border border-border'
          )}
        >
          {mobileRenderRow && (
            <div className="md:hidden divide-y divide-border">
              {data.map((row) => {
                const rowId = getRowId(row);
                return (
                  <div
                    key={rowId}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn('p-3.5', onRowClick && 'cursor-pointer active:bg-surface-hover')}
                  >
                    {mobileRenderRow(row)}
                  </div>
                );
              })}
            </div>
          )}

          <div className={mobileRenderRow ? 'hidden md:block' : 'block'}>
            <Table aria-label={ariaLabel}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {selectable && (
                    <TableHead className="w-10 px-3">
                      <input
                        type="checkbox"
                        aria-label="Select all rows on current page"
                        checked={allPageSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = somePageSelected;
                        }}
                        onChange={toggleSelectAllPage}
                        className="h-4 w-4 rounded-[4px] border-input accent-[var(--iq-primary)] cursor-pointer"
                      />
                    </TableHead>
                  )}

                  {visibleColumns.map((col) => {
                    const sortField = col.sortKey || col.key;
                    const isSorted = col.sortable && sortBy === sortField;
                    const ariaSort = col.sortable
                      ? isSorted
                        ? sortOrder === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                      : undefined;

                    return (
                      <TableHead
                        key={col.key}
                        align={col.align || (col.numeric ? 'right' : 'left')}
                        aria-sort={ariaSort}
                        className={col.headClassName}
                      >
                        {col.sortable && onSortChange ? (
                          <button
                            type="button"
                            onClick={() => onSortChange(sortField)}
                            className={`inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer ${
                              col.align === 'right' || col.numeric ? 'flex-row-reverse' : ''
                            }`}
                          >
                            <span>{col.label}</span>
                            {isSorted ? (
                              sortOrder === 'asc' ? (
                                <ArrowUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              )
                            ) : (
                              <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
                            )}
                          </button>
                        ) : (
                          col.label
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              </TableHeader>

              <TableBody>
                {data.map((row) => {
                  const rowId = getRowId(row);
                  const isSelected = selectedIds.includes(rowId);

                  return (
                    <TableRow
                      key={rowId}
                      data-state={isSelected ? 'selected' : undefined}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      className={onRowClick ? 'cursor-pointer' : ''}
                    >
                      {selectable && (
                        <TableCell
                          className={cn('w-10 px-3', isCompact && 'py-1.5')}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select row ${rowId}`}
                            checked={isSelected}
                            onChange={() => toggleSelectRow(rowId)}
                            className="h-4 w-4 rounded-[4px] border-input accent-[var(--iq-primary)] cursor-pointer"
                          />
                        </TableCell>
                      )}

                      {visibleColumns.map((col) => (
                        <TableCell
                          key={col.key}
                          align={col.align || (col.numeric ? 'right' : 'left')}
                          numeric={Boolean(col.numeric)}
                          className={cn(isCompact && 'py-1.5 text-xs', col.cellClassName)}
                        >
                          {col.render ? col.render(row) : row[col.key] ?? '—'}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {pagination && (
            <Pagination
              pagination={pagination}
              onPageChange={onPageChange}
              onPageSizeChange={onPageSizeChange}
            />
          )}
        </div>
      )}
    </div>
  );
}
