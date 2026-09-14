import React from 'react';
import { Clock } from 'lucide-react';
import { iconWell, sidebarPanel } from './themeClasses';
import { INCIDENT_AGING_BUCKETS } from '../data/aiSocKpiData';
import PartitionBarList from './PartitionBarList';

export default function IncidentAgingPanel({ aging, loading }) {
  const rows = INCIDENT_AGING_BUCKETS.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    count: Number(aging?.[bucket.key]) || 0,
    barClass: 'bg-sky-500',
  }));
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <div className={sidebarPanel}>
      <div className="flex items-center gap-2 mb-1">
        <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
          <Clock className="h-3.5 w-3.5 theme-text-secondary" />
        </div>
        <h3 className="text-xs font-semibold theme-text-primary">Incident Aging</h3>
      </div>
      {/* <p className="text-[10px] theme-text-secondary mb-3">
        {loading ? 'Loading…' : `${total} open incidents by age`}
      </p> */}
      <PartitionBarList
        rows={rows}
        loading={loading}
        layout="inline"
        defaultBarClass="bg-sky-500"
        labelWidth="w-[72px]"
        valueWidth="w-6"
        listClassName="space-y-2.5"
      />
    </div>
  );
}
