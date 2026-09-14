import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { iconWell, sidebarPanel } from './themeClasses';
import { INCIDENT_SEVERITY_LEVELS } from '../data/aiSocKpiData';
import PartitionBarList from './PartitionBarList';

export default function IncidentSeverityPanel({ severity, loading }) {
  const rows = INCIDENT_SEVERITY_LEVELS.map((level) => ({
    ...level,
    count: Number(severity?.[level.key]) || 0,
  }));
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <div className={sidebarPanel}>
      <div className="flex items-center gap-2 mb-1">
        <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
          <AlertTriangle className="h-3.5 w-3.5 theme-text-secondary" />
        </div>
        <h3 className="text-xs font-semibold theme-text-primary">Incident by Severity</h3>
      </div>
      <p className="text-[10px] theme-text-secondary mb-3">
        {loading ? 'Loading…' : `${total} incidents`}
      </p>
      <PartitionBarList
        rows={rows}
        loading={loading}
        layout="stacked"
        listClassName="space-y-2.5"
      />
    </div>
  );
}
