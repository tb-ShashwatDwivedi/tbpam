import React from 'react';
import KpiCard from './KpiCard';
import KpiSectionHeader, { countKpiWarnings } from './KpiSectionHeader';

export default function UebaKpiGrid({ kpis, onKpiClick }) {
  if (!kpis?.length) return null;

  return (
    <section className="rounded-xl p-4 border theme-border-primary theme-bg-secondary overflow-hidden">
      <KpiSectionHeader
        title="Event Rarity Analytics"
        kpiCount={kpis.length}
        warningCount={countKpiWarnings(kpis)}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {kpis.map((kpi) => (
          <KpiCard
            key={kpi.id}
            kpi={kpi}
            onClick={onKpiClick}
          />
        ))}
      </div>
    </section>
  );
}
