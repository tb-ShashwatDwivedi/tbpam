import React from 'react';
import KpiCard from './KpiCard';


export default function CategorySection({ category, onKpiClick, searchQuery = '' }) {
  const filteredKpis = searchQuery
    ? category.kpis.filter(
        (k) =>
          k.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          k.source.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : category.kpis;

  if (!filteredKpis.length) return null;

  return (
    <section className={`rounded-xl p-4 ${category.bgClass}`}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <h2 className={`text-sm font-semibold ${category.titleClass}`}>{category.title}</h2>
          {/* <span className={pillBadge}>{filteredKpis.length} KPIs</span> */}
        </div>
        {/* {category.warningCount > 0 && (
          <StatusBadge status="warning" label={`${category.warningCount} warning`} />
        )} */}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {filteredKpis.map((kpi) => (
          <KpiCard key={kpi.id} kpi={kpi} onClick={onKpiClick} />
        ))}
      </div>
    </section>
  );
}
