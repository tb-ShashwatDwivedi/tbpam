import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  KpiTile,
  KpiRow,
  ChartCard,
  ChartGrid,
  ChartBox,
  dashboardDonutChartMargin,
  dashboardDonutChartBoxClassName,
  DashboardDonutLegend,
} from '../shared/DashboardPrimitives';
import { useDashboard } from '../../../hooks/useDashboard';
import { API } from '../../../components/api/main';
import { buildBackendSseUrl } from '../../../components/api/fetchApi';
import { parseNacDashboardStatusPayload } from '../../../components/api/apiHelpers';

const PIE_COLORS = ['#22c55e', '#ef4444', '#0ea5e9', '#f59e0b', '#8b5cf6', '#64748b'];

const CATEGORY_FILL = {
  Healthy: '#22c55e',
  Quarantine: '#ef4444',
  guest: '#8b5cf6',
  default: '#0ea5e9',
  Unassigned: '#64748b',
};

function fmtCount(v, loading) {
  if (loading) return '…';
  if (v == null || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString();
}

function TbNacDashboard() {
  const { data, errors, loading: dashboardLoading } = useDashboard();
  const nac = data.nacDashboard && typeof data.nacDashboard === 'object' ? data.nacDashboard : {};
  const nacError = errors.nacDashboard;
  const nodeErrors = Array.isArray(nac.nodeErrors) ? nac.nodeErrors : [];

  const [statusMetrics, setStatusMetrics] = useState(null);
  const [sseError, setSseError] = useState(null);

  useEffect(() => {
    let source;
    try {
      source = new EventSource(buildBackendSseUrl(API.NAC_DASHBOARD_STATUS));
    } catch (err) {
      setStatusMetrics(null);
      setSseError(err?.message || String(err));
      return undefined;
    }

    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        setStatusMetrics(parseNacDashboardStatusPayload(parsed));
        setSseError(null);
      } catch (err) {
        console.error('NAC dashboard_status SSE parse error', err);
        setSseError('Invalid dashboard status payload');
      }
    };

    source.onerror = () => {
      setSseError('Dashboard status stream disconnected');
      source.close();
    };

    return () => source.close();
  }, []);

  const metricsLoading = dashboardLoading || (statusMetrics == null && !sseError);

  const categoryPieData = useMemo(() => {
    const series = statusMetrics?.pieSeries;
    if (!Array.isArray(series) || series.length === 0) return [];
    return series.map((row, i) => ({
      name: row?.name ?? `Category ${i + 1}`,
      value: Number(row?.value) || 0,
      fill: CATEGORY_FILL[row?.name] ?? PIE_COLORS[i % PIE_COLORS.length],
    }));
  }, [statusMetrics?.pieSeries]);

  const upClusterLabel = useMemo(() => {
    const ips = nac.upIps;
    if (!Array.isArray(ips) || ips.length === 0) return null;
    return ips.join(', ');
  }, [nac.upIps]);

  return (
    <div className="space-y-2 theme-text-primary">
      {(nacError || sseError || nodeErrors.length > 0) && (
        <div className="text-[10px] text-rose-500 dark:text-rose-400 space-y-0.5">
          {nacError ? <p title={nacError}>NAC: {nacError}</p> : null}
          {sseError ? <p title={sseError}>Dashboard status: {sseError}</p> : null}
          {nodeErrors.map((err) => (
            <p key={err.ip} title={err.message}>
              NAC {err.ip}: {err.message}
            </p>
          ))}
        </div>
      )}

      {upClusterLabel ? (
        <p className="text-[10px] theme-text-secondary">
          Active cluster{nac.upIps?.length > 1 ? 's' : ''}: {upClusterLabel}
        </p>
      ) : !dashboardLoading && !nacError ? (
        <p className="text-[10px] theme-text-secondary">No cluster nodes with status &quot;up&quot;.</p>
      ) : null}

      <KpiRow>
        <KpiTile
          label="Total nodes"
          value={fmtCount(statusMetrics?.totalNodes, metricsLoading)}
          accent="emerald"
        />
        {/* <KpiTile
          label="Healthy nodes"
          value={fmtCount(statusMetrics?.healthyNodes, metricsLoading)}
          accent="sky"
        /> */}
        <KpiTile
          label="Quarantined nodes"
          value={fmtCount(statusMetrics?.quarantinedNodes, metricsLoading)}
          accent="rose"
        />
        <KpiTile
          label="Total switches"
          value={fmtCount(statusMetrics?.totalSwitches, metricsLoading)}
          accent="violet"
        />
      </KpiRow>

      <ChartGrid>
        <ChartCard title="Nodes by category" className="w-full md:col-span-3">
          <ChartBox className={dashboardDonutChartBoxClassName}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart margin={dashboardDonutChartMargin}>
                <Pie
                  data={
                    categoryPieData.length > 0
                      ? categoryPieData
                      : [{ name: 'No data', value: 1, fill: '#e2e8f0' }]
                  }
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="48%"
                  innerRadius={38}
                  outerRadius={56}
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={2}
                >
                  {(categoryPieData.length > 0
                    ? categoryPieData
                    : [{ name: 'No data', value: 1, fill: '#e2e8f0' }]
                  ).map((e) => (
                    <Cell key={e.name} fill={e.fill} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, n) => [v, n]} />
                <Legend content={<DashboardDonutLegend />} verticalAlign="bottom" />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
      </ChartGrid>
    </div>
  );
}

export default TbNacDashboard;
