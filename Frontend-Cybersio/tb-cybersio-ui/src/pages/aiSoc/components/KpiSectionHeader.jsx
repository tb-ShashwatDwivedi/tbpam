import React from 'react';
import StatusBadge from './StatusBadge';

const KPI_COUNT_BADGE =
  'text-[10px] px-1.5 py-0.5 rounded border bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/40';

export function countKpiWarnings(kpis = []) {
  return kpis.filter((kpi) => kpi.status === 'warning' || kpi.status === 'critical').length;
}

export default function KpiSectionHeader({
  title,
  kpiCount = 0,
  warningCount = 0,
  titleClass = 'text-sky-600 dark:text-sky-400',
}) {
  return (
    <div className="flex items-center justify-between gap-2 mb-3">
      <div className="flex items-center gap-2 min-w-0">
        <h2 className={`text-sm font-semibold shrink-0 ${titleClass}`}>{title}</h2>
        {/* <span className={KPI_COUNT_BADGE}>
          {kpiCount} KPI{kpiCount === 1 ? '' : 's'}
        </span> */}
      </div>
      {warningCount > 0 && (
        <StatusBadge
          status="warning"
          label={`${warningCount} warning${warningCount === 1 ? '' : 's'}`}
        />
      )}
    </div>
  );
}
