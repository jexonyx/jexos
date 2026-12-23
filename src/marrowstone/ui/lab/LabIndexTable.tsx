import { Fragment, useCallback, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

export type LabProjectStatus = 'ACTIVE' | 'EXPERIMENTAL' | 'ARCHIVED';

export interface LabProject {
  id: string;
  name: string;
  stack: string;
  status: LabProjectStatus;
  year: string | number;
  summary?: string;
  href?: string;
  repo?: string;
  metrics?: string[];
}

export type LabSortKey = 'id' | 'name' | 'status' | 'year';
export type LabSortDirection = 'asc' | 'desc';
export type LabStatusFilter = 'ALL' | LabProjectStatus;

export interface LabIndexTableProps {
  rows: LabProject[];
  onSelectRow?: (row: LabProject) => void;
  initialSortKey?: LabSortKey;
  initialSortDirection?: LabSortDirection;
  className?: string;
}

const STATUS_FILTERS: readonly LabStatusFilter[] = [
  'ALL',
  'ACTIVE',
  'EXPERIMENTAL',
  'ARCHIVED',
];

const STATUS_ORDER: Record<LabProjectStatus, number> = {
  ACTIVE: 0,
  EXPERIMENTAL: 1,
  ARCHIVED: 2,
};

function compareProjects(a: LabProject, b: LabProject, key: LabSortKey): number {
  let result = 0;
  switch (key) {
    case 'id':
      result = a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
      break;
    case 'name':
      result = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      break;
    case 'status':
      result = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      break;
    case 'year':
      result = String(a.year).localeCompare(String(b.year), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      break;
  }

  if (result !== 0) return result;
  return a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
}

function badgeToneForStatus(status: LabProjectStatus): 'organic' | 'signal' | undefined {
  if (status === 'ACTIVE') return 'organic';
  if (status === 'EXPERIMENTAL') return 'signal';
  return undefined;
}

export function LabIndexTable({
  rows,
  onSelectRow,
  initialSortKey = 'id',
  initialSortDirection = 'asc',
  className,
}: LabIndexTableProps) {
  const [sortKey, setSortKey] = useState<LabSortKey>(initialSortKey);
  const [sortDirection, setSortDirection] = useState<LabSortDirection>(initialSortDirection);
  const [statusFilter, setStatusFilter] = useState<LabStatusFilter>('ALL');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  const rowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map());

  const setRowRef = useCallback((id: string, el: HTMLTableRowElement | null) => {
    if (el) {
      rowRefs.current.set(id, el);
    } else {
      rowRefs.current.delete(id);
    }
  }, []);

  const handleSort = useCallback(
    (key: LabSortKey) => {
      if (sortKey === key) {
        setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortKey(key);
        setSortDirection('asc');
      }
    },
    [sortKey]
  );

  const visibleRows = useMemo(() => {
    const filtered =
      statusFilter === 'ALL' ? rows : rows.filter((row) => row.status === statusFilter);
    const directionFactor = sortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => directionFactor * compareProjects(a, b, sortKey));
  }, [rows, statusFilter, sortKey, sortDirection]);

  const hasInlineDetail = useCallback((row: LabProject): boolean => {
    return Boolean(row.summary || (row.metrics && row.metrics.length > 0) || row.repo);
  }, []);

  const activateRow = useCallback(
    (row: LabProject) => {
      onSelectRow?.(row);
      if (hasInlineDetail(row)) {
        setExpandedRowId((prev) => (prev === row.id ? null : row.id));
      } else if (row.href) {
        window.location.assign(row.href);
      }
    },
    [onSelectRow, hasInlineDetail]
  );

  const handleRowKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTableRowElement>, row: LabProject, index: number) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activateRow(row);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        const nextRow = visibleRows[index + 1];
        if (nextRow) rowRefs.current.get(nextRow.id)?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const prevRow = visibleRows[index - 1];
        if (prevRow) rowRefs.current.get(prevRow.id)?.focus();
      } else if (event.key === 'Escape' && expandedRowId === row.id) {
        event.preventDefault();
        setExpandedRowId(null);
      }
    },
    [activateRow, visibleRows, expandedRowId]
  );

  const renderSortHeader = (label: string, key: LabSortKey) => {
    const isSorted = sortKey === key;
    const ariaSort = isSorted
      ? sortDirection === 'asc'
        ? 'ascending'
        : 'descending'
      : 'none';
    const indicator = isSorted ? (sortDirection === 'asc' ? '▲' : '▼') : '·';

    return (
      <th scope="col" aria-sort={ariaSort}>
        <button
          type="button"
          className="ms-table-sort-btn"
          data-sort-key={key}
          data-sorted={isSorted}
          onClick={() => handleSort(key)}
        >
          <span>{label}</span>
          <span className="ms-table-sort-indicator" aria-hidden="true">
            {indicator}
          </span>
        </button>
      </th>
    );
  };

  const rootClassName = className ? `ms-lab-table ${className}` : 'ms-lab-table';

  return (
    <section className={rootClassName} aria-label="Lab project index">
      <div className="ms-table-toolbar">
        <div className="ms-table-filters" role="group" aria-label="Filter projects by status">
          {STATUS_FILTERS.map((status) => {
            const isActive = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                className="ms-btn"
                data-tone={status === 'EXPERIMENTAL' ? 'signal' : undefined}
                data-active={isActive}
                aria-pressed={isActive}
                onClick={() => setStatusFilter(status)}
              >
                {status}
              </button>
            );
          })}
        </div>
        <span className="ms-table-count">
          ENTRIES: {String(visibleRows.length).padStart(2, '0')} / {String(rows.length).padStart(2, '0')}
        </span>
      </div>

      <div className="ms-table-scroll">
        <table className="ms-table">
          <thead>
            <tr>
              {renderSortHeader('ID', 'id')}
              {renderSortHeader('PROJECT', 'name')}
              <th scope="col">
                <span className="ms-table-th-static">STACK</span>
              </th>
              {renderSortHeader('STATUS', 'status')}
              {renderSortHeader('YEAR', 'year')}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="ms-table-empty">
                  [NO PROJECTS MATCH STATUS: {statusFilter}]
                </td>
              </tr>
            ) : (
              visibleRows.map((row, index) => {
                const expandable = hasInlineDetail(row);
                const isExpanded = expandable && expandedRowId === row.id;
                const tone = badgeToneForStatus(row.status);
                return (
                  <Fragment key={row.id}>
                    <tr
                      ref={(el) => setRowRef(row.id, el)}
                      tabIndex={0}
                      className="ms-table-row"
                      data-row-id={row.id}
                      data-expanded={isExpanded}
                      aria-expanded={expandable ? isExpanded : undefined}
                      onClick={() => activateRow(row)}
                      onKeyDown={(e) => handleRowKeyDown(e, row, index)}
                    >
                      <td className="ms-table-cell-id">{row.id}</td>
                      <td className="ms-table-cell-project">{row.name}</td>
                      <td className="ms-table-cell-stack">{row.stack}</td>
                      <td>
                        <span className="ms-badge" data-tone={tone}>
                          {row.status}
                        </span>
                      </td>
                      <td className="ms-table-cell-year">{row.year}</td>
                    </tr>

                    {isExpanded && (
                      <tr className="ms-table-detail-row" data-detail-for={row.id}>
                        <td colSpan={5}>
                          <div className="ms-table-detail-drawer" data-tone={tone}>
                            {row.summary && (
                              <p className="ms-table-detail-summary">{row.summary}</p>
                            )}
                            <div className="ms-table-detail-footer">
                              {row.metrics && row.metrics.length > 0 && (
                                <div className="ms-table-detail-metrics">
                                  {row.metrics.map((metric) => (
                                    <span key={metric} className="ms-badge">
                                      {metric}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <div className="ms-table-detail-links">
                                {row.href && (
                                  <a
                                    href={row.href}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    OPEN PROJECT ↗
                                  </a>
                                )}
                                {row.repo && (
                                  <a
                                    href={row.repo}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    SOURCE REPO ↗
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default LabIndexTable;
