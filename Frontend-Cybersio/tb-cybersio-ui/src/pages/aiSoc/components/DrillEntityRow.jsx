import React from 'react';
import { ChevronRight } from 'lucide-react';
import DetailMetricColumn from './DetailMetricColumn';
import { pillBadge } from './themeClasses';
import {
  buildEntityMetaChips,
  formatRowLabel,
  getRowMetric,
} from './drillRowUtils';

export default function DrillEntityRow({
  row,
  view,
  clickable = false,
  onClick,
}) {
  const metric = getRowMetric(row, view);
  const chips = buildEntityMetaChips(row, view);
  const typeLabel = row.accountType || row.entityType || row.category;
  const title = formatRowLabel(row);
  const Tag = clickable ? 'button' : 'div';

  return (
    <Tag
      type={clickable ? 'button' : undefined}
      onClick={clickable ? onClick : undefined}
      className={`text-left w-full rounded-lg border theme-border-primary theme-bg-primary px-3 py-2 ${
        clickable
          ? 'cursor-pointer hover:theme-bg-tertiary transition-colors group'
          : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <p
              className="text-sm font-semibold theme-text-primary truncate max-w-full"
              title={row.label || row.key}
            >
              {title}
            </p>
            {typeLabel && (
              <span className={`${pillBadge} capitalize shrink-0`}>
                {typeLabel}
              </span>
            )}
          </div>

          {chips.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {chips.map((chip) => (
                <span
                  key={chip.label}
                  className="inline-flex items-center gap-1 rounded border theme-border-primary theme-bg-tertiary/60 px-1.5 py-0.5 text-[10px] theme-text-secondary tabular-nums"
                >
                  <span className="opacity-70">{chip.label}</span>
                  <span className="font-medium theme-text-primary">
                    {chip.value}
                  </span>
                </span>
              ))}
            </div>
          )}

          {row.failedAttempts != null && (
            <p className="text-[10px] theme-text-secondary mt-1 tabular-nums">
              {row.successfulAttempts ?? 0} ok / {row.failedAttempts ?? 0}{' '}
              failed
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <DetailMetricColumn label={metric.label} value={metric.value} />
          {clickable && (
            <ChevronRight className="h-3.5 w-3.5 theme-text-secondary opacity-50 group-hover:opacity-80 shrink-0" />
          )}
        </div>
      </div>
    </Tag>
  );
}
