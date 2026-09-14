import React from 'react';
import PartitionBar from './PartitionBar';
import { getBarDenominator, getBarWidthPercent } from './partitionBarUtils';

/**
 * Shared partition bar list for AI SOC dashboard charts.
 * layout: 'inline' (label | bar | value) or 'stacked' (header row + full-width bar).
 */
export default function PartitionBarList({
  rows = [],
  loading = false,
  layout = 'inline',
  defaultBarClass = 'bg-sky-500',
  labelWidth = 'w-[88px]',
  valueWidth = 'w-10',
  showPercent = false,
  onRowClick,
  maxHeight,
  emptyMessage = 'No data',
  barScale = 'total',
  listClassName = 'space-y-2',
  className = '',
}) {
  const counts = rows.map((row) => row.count);
  const total = getBarDenominator(counts, 'total');

  return (
    <ul
      className={`${listClassName} ${maxHeight || ''} ${maxHeight ? 'overflow-y-auto overflow-x-hidden pr-1' : ''} ${className}`}
    >
      {loading && (
        <li className="text-[10px] theme-text-secondary py-1">Loading…</li>
      )}
      {!loading && rows.length === 0 && (
        <li className="text-[10px] theme-text-secondary py-1">{emptyMessage}</li>
      )}
      {!loading &&
        rows.map((row) => {
          const barClass = row.barClass || defaultBarClass;
          const widthPct = getBarWidthPercent(row.count, counts, barScale);
          const displayValue =
            row.displayValue != null ? row.displayValue : row.count;
          const pct =
            total > 0 ? ((Number(row.count) || 0) / total) * 100 : 0;
          const clickable = Boolean(onRowClick) && row.count > 0;
          const Tag = clickable ? 'button' : 'div';

          if (layout === 'stacked') {
            return (
              <li key={row.key}>
                <Tag
                  type={clickable ? 'button' : undefined}
                  onClick={clickable ? () => onRowClick(row) : undefined}
                  className={`text-left w-full rounded-md transition-colors ${
                    clickable ? 'cursor-pointer hover:theme-bg-tertiary p-1 -m-1' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {row.dotClass && (
                        <span className={`h-2 w-2 rounded-full shrink-0 ${row.dotClass}`} />
                      )}
                      <span className="text-[11px] theme-text-primary">{row.label}</span>
                    </div>
                    <span className="text-[11px] font-semibold theme-text-primary tabular-nums shrink-0">
                      {loading ? '…' : displayValue}
                      {showPercent && !loading && (
                        <span className="text-[10px] font-normal theme-text-secondary ml-1">
                          ({pct.toFixed(1)}%)
                        </span>
                      )}
                    </span>
                  </div>
                  <PartitionBar
                    widthPct={widthPct}
                    barClass={barClass}
                    loading={loading}
                  />
                </Tag>
              </li>
            );
          }

          return (
            <li key={row.key} className="flex items-center gap-2 min-w-0">
              <span
                className={`text-[10px] theme-text-secondary shrink-0 truncate ${labelWidth}`}
                title={row.label}
              >
                {row.label}
              </span>
              <PartitionBar
                widthPct={widthPct}
                barClass={barClass}
                loading={loading}
                className="flex-1 min-w-0"
              />
              <span
                className={`text-[11px] font-semibold theme-text-primary tabular-nums text-right shrink-0 ${valueWidth}`}
              >
                {loading ? '…' : displayValue}
              </span>
            </li>
          );
        })}
    </ul>
  );
}
