import React from 'react';

export default function DetailMetricColumn({
  label,
  value,
  valueClassName = 'text-amber-500',
  className = '',
}) {
  return (
    label != "Count" && (
      <div className={`text-right shrink-0 ${className}`}>
        <p className="text-[9px] font-medium theme-text-secondary uppercase tracking-wide">
          {label}
        </p>
        <p className={`text-sm font-bold tabular-nums ${valueClassName}`}>
          {value}
        </p>
      </div>

    )

  );
}
