import React from 'react';

const STATUS_STYLES = {
  good: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30',
  warning:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30',
  critical:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30',
};

const DOT_STYLES = {
  good: 'bg-emerald-500 dark:bg-emerald-400',
  warning: 'bg-amber-500 dark:bg-amber-400',
  critical: 'bg-rose-500 dark:bg-rose-400',
};

export function StatusDot({ status = 'good' }) {
  return (
    <span
      className={`inline-block h-1.5 w-1.5 rounded-full shrink-0 ${DOT_STYLES[status] || DOT_STYLES.good}`}
    />
  );
}

export default function StatusBadge({ status = 'good', label }) {
  return (
    <span
      className={`text-[10px] px-1.5 py-0.5 rounded border capitalize ${STATUS_STYLES[status] || STATUS_STYLES.good}`}
    >
      {label || status}
    </span>
  );
}
