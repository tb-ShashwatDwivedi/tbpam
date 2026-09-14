import React from 'react';
import IncidentAgingPanel from './IncidentAgingPanel';
import IncidentStatusPanel from './IncidentStatusPanel';
import IncidentSeverityPanel from './IncidentSeverityPanel';

export default function DashboardSidebar({
  incidentAging,
  incidentByStatus,
  incidentBySeverity,
  metricsLoading,
}) {
  return (
    <aside className="ai-soc-sidebar space-y-3">
      <IncidentAgingPanel aging={incidentAging} loading={metricsLoading} />
      <IncidentStatusPanel status={incidentByStatus} loading={metricsLoading} />
      <IncidentSeverityPanel severity={incidentBySeverity} loading={metricsLoading} />
    </aside>
  );
}
