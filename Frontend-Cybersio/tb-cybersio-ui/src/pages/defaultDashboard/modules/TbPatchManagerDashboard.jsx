import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
 
} from 'recharts';
import {
  KpiTile,
  KpiRow,
  ChartCard,
  ChartBox,
  chartMargins,
  axisTickStyle,
} from '../shared/DashboardPrimitives';
import { useDashboard } from '../../../hooks/useDashboard';

const complianceDonut = [
  { name: 'Compliant', value: 6842, fill: '#22c55e' },
  { name: 'Partial', value: 420, fill: '#f59e0b' },
  { name: 'Non-compliant', value: 198, fill: '#ef4444' },
];

function fmtCount(v) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString();
}

function TbPatchManagerDashboard() {
  const { data, errors, loading } = useDashboard();
  const raw = data.patchDeployKpi;
  const kpi = raw && typeof raw === 'object' ? raw : {};
  const deployError = errors.patchDeployKpi;
  const chartError = errors.patchFailedDeployChart;
  const totalDeployChartError = errors.patchTotalDeployChart;

  const totalDeploySeries = useMemo(() => {
    const series = data.patchTotalDeployChart;
    if (!Array.isArray(series)) return [];
    return series.map((row) => ({
      date: row?.date ?? '',
      count: Number(row?.count) || 0,
    }));
  }, [data.patchTotalDeployChart]);

  const failedDeploySeries = useMemo(() => {
    const series = data.patchFailedDeployChart;
    if (!Array.isArray(series)) return [];
    return series.map((row) => ({
      date: row?.date ?? '',
      count: Number(row?.count) || 0,
    }));
  }, [data.patchFailedDeployChart]);

  return (
    <div className="space-y-2 theme-text-primary">
      {(deployError || chartError || totalDeployChartError) && (
        <div className="text-[10px] text-rose-500 dark:text-rose-400 space-y-0.5">
          {deployError ? <p title={deployError}>Patch KPI: {deployError}</p> : null}
          {chartError ? <p title={chartError}>Failed deploy chart: {chartError}</p> : null}
          {totalDeployChartError ? (
            <p title={totalDeployChartError}>Total deploy trend: {totalDeployChartError}</p>
          ) : null}
        </div>
      )}

      <KpiRow>
        <KpiTile
          label="Successful deployments"
          value={loading ? '…' : fmtCount(kpi.success)}
          accent="emerald"
        />
        <KpiTile label="Failed" value={loading ? '…' : fmtCount(kpi.failed)} accent="rose" />
        <KpiTile label="Pending" value={loading ? '…' : fmtCount(kpi.pending)} accent="amber" />
        <KpiTile label="Processing" value={loading ? '…' : fmtCount(kpi.processing)} accent="sky" />
        <KpiTile label="Cancelled" value={loading ? '…' : fmtCount(kpi.cancelled)} accent="violet" />
      </KpiRow>

      <div className="flex flex-row flex-nowrap gap-1.5 w-full items-stretch overflow-x-auto min-w-0">
        <ChartCard title="Patch deployment trend" className="flex-1 min-w-[200px] basis-0">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={totalDeploySeries} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis
                  dataKey="date"
                  tick={axisTickStyle}
                  tickFormatter={(d) => (typeof d === 'string' && d.length >= 10 ? d.slice(5, 10) : d)}
                  minTickGap={10}
                  angle={totalDeploySeries.length > 18 ? -30 : 0}
                  textAnchor={totalDeploySeries.length > 18 ? 'end' : 'middle'}
                  height={totalDeploySeries.length > 18 ? 44 : 28}
                />
                <YAxis tick={axisTickStyle} width={32} allowDecimals={false} />
                <Tooltip labelFormatter={(d) => d} formatter={(v) => [v, 'Deployments']} />
                <Line
                  type="monotone"
                  dataKey="count"
                  stroke="#14b8a6"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  name="Deployments"
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        <ChartCard title="Failed deploy analytics" className="flex-1 min-w-[200px] basis-0">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={failedDeploySeries} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis
                  dataKey="date"
                  tick={axisTickStyle}
                  tickFormatter={(d) => (typeof d === 'string' && d.length >= 10 ? d.slice(5, 10) : d)}
                  minTickGap={10}
                  angle={failedDeploySeries.length > 18 ? -30 : 0}
                  textAnchor={failedDeploySeries.length > 18 ? 'end' : 'middle'}
                  height={failedDeploySeries.length > 18 ? 44 : 28}
                />
                <YAxis tick={axisTickStyle} width={28} allowDecimals={false} />
                <Tooltip
                  labelFormatter={(d) => d}
                  formatter={(v) => [v, 'Count']}
                />
                <Bar dataKey="count" fill="#ef4444" radius={[4, 4, 0, 0]} name="Failed deploys" />
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        {/* <ChartCard title="Compliance distribution">
          <ChartBox className="flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={complianceDonut} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={36} outerRadius={54}>
                  {complianceDonut.map((e) => (
                    <Cell key={e.name} fill={e.fill} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => [v.toLocaleString(), 'Systems']} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard> */}
      </div>
    </div>
  );
}

export default TbPatchManagerDashboard;
