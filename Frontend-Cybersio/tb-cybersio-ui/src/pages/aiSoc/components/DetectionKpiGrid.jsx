import React, { useMemo } from 'react';
import KpiCard from './KpiCard';
import KpiSectionHeader, { countKpiWarnings } from './KpiSectionHeader';
import BarMetricRows from './BarMetricRows';

const DETECTOR_DISPLAY = {
  ueba_user_activity_v2: 'Unusual User Activity',
  ueba_auth_failures_v2: 'Failed Login Surge',
  ueba_host_activity_v2: 'Unusual Host Activity',
  ueba_process_execution_v1: 'Suspicious Process Execution',
  network_traffic_spike_v1: 'Network Traffic Spike',
  auth_activity_spike_v1: 'Authentication Spike',
  file_integrity_anomaly_v1: 'File Integrity Anomaly',
  ueba_process_activity_v2 : 'Unusual Process Activity',
  ueba_source_ip_activity_v2 : 'Unusual Source IP Activity',
};

function getDetectorBaseKey(key) {
  return String(key || '').split(' ')[0].trim();
}

function formatDetectorLabel(key) {
  const baseKey = getDetectorBaseKey(key);
  if (DETECTOR_DISPLAY[baseKey]) return DETECTOR_DISPLAY[baseKey];
  return baseKey.replace(/_v\d+$/, '').replace(/_/g, ' ');
}

export default function DetectionKpiGrid({ kpis, detectorPerformance, metricsLoading, onKpiClick }) {
  const detectorRows = useMemo(
    () =>
      (detectorPerformance?.detectors || []).map((item) => {
        const avgScore = Number(item.avgScore) || 0;
        return {
          key: item.key,
          label: formatDetectorLabel(item.key),
          count: avgScore,
          displayValue: avgScore.toFixed(2),
        };
      }),
    [detectorPerformance],
  );

  if (!kpis?.length) return null;

  return (
    <section className="rounded-xl p-4 border theme-border-primary theme-bg-secondary overflow-hidden">
      <KpiSectionHeader
        title="AI Detection Performance"
        kpiCount={kpis.length}
        warningCount={countKpiWarnings(kpis)}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {kpis.map((kpi) => (
          <KpiCard key={kpi.id} kpi={kpi} onClick={onKpiClick} />
        ))}
      </div>

      <div className="mt-4 pt-4 border-t theme-border-primary min-w-0 overflow-hidden">
        <BarMetricRows
          title="Detector Performance"
          subtitle="Value: avg score"
          rows={detectorRows}
          loading={metricsLoading}
          barClass="bg-sky-500"
          labelWidth="w-[100px]"
          valueWidth="w-12"
          maxHeight="max-h-[180px]"
          barScale="percent"
        />
      </div>
    </section>
  );
}
