import React from 'react';
import DetailMetricColumn from './DetailMetricColumn';
import { pillBadge } from './themeClasses';
import {
  buildDrillDetailFields,
  formatRowLabel,
  getRowMetric,
  isLongDetailValue,
} from './drillRowUtils';

export default function DrillRecordCard({ row, view }) {
  const metric = getRowMetric(row, view);
  const fields = buildDrillDetailFields(row, view, { omitType: true });
  const typeLabel = row.accountType || row.entityType || row.eventCategory;
  const title = formatRowLabel(row);
  const showMetric = metric.label !== 'Count';

  return (
    <div className="w-full rounded-lg border theme-border-primary theme-bg-primary p-3">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <p
            className="text-sm font-semibold theme-text-primary truncate"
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
        {showMetric && (
          <DetailMetricColumn label={metric.label} value={metric.value} />
        )}
      </div>

      {fields.length > 0 ? (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
          {fields.map((field) => {
            const long = isLongDetailValue(field.label);
            return (
              <div
                key={`${field.label}-${String(field.value).slice(0, 24)}`}
                className={long ? 'sm:col-span-2 min-w-0' : 'min-w-0'}
              >
                <dt className="text-[9px] font-medium uppercase tracking-wide theme-text-secondary">
                  {field.label}
                </dt>
                <dd
                  className={`mt-0.5 text-[11px] theme-text-primary ${
                    long
                      ? 'font-mono break-all leading-relaxed'
                      : 'truncate'
                  }`}
                  title={String(field.value)}
                >
                  {field.value}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </div>
  );
}
