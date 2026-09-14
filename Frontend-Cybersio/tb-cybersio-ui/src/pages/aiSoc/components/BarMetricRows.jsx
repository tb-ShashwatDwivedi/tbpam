import React from 'react';
import PartitionBarList from './PartitionBarList';

export default function BarMetricRows({
  title,
  subtitle,
  rows = [],
  loading = false,
  barClass = 'bg-sky-500',
  labelWidth = 'w-[88px]',
  valueWidth = 'w-10',
  maxHeight = 'max-h-[140px]',
  emptyMessage = 'No data',
  barScale = 'total',
  layout = 'inline',
  showPercent = false,
  listClassName,
}) {
  return (
    <div className="min-w-0">
      {title && (
        <h4 className="text-[10px] font-semibold theme-text-primary">{title}</h4>
      )}
      {subtitle && (
        <p className="text-[10px] theme-text-secondary mt-0.5 mb-2">{subtitle}</p>
      )}
      <PartitionBarList
        rows={rows}
        loading={loading}
        layout={layout}
        defaultBarClass={barClass}
        labelWidth={labelWidth}
        valueWidth={valueWidth}
        showPercent={showPercent}
        maxHeight={maxHeight}
        emptyMessage={emptyMessage}
        barScale={barScale}
        listClassName={listClassName}
      />
    </div>
  );
}
