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
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  KpiTile,
  KpiRow,
  ChartCard,
  ChartGrid,
  ChartBox,
  chartMargins,
  axisTickStyle,
} from '../shared/DashboardPrimitives';
import { useDashboard } from '../../../hooks/useDashboard';

const SEVERITY_COLORS = {
  critical: '#7f1d1d',
  high: '#ea580c',
  medium: '#ca8a04',
  low: '#16a34a',
  informational: '#64748b',
};

function fmtCount(v) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString();
}

function formatTimelineLabel(dateIso) {
  if (!dateIso || typeof dateIso !== 'string') return '';
  return dateIso.length >= 10 ? dateIso.slice(5, 10) : dateIso;
}

function TbVaDashboard() {
  const { data, errors, loading } = useDashboard();

  const scanStats = data.vaScannerSummary && typeof data.vaScannerSummary === 'object'
    ? data.vaScannerSummary
    : {};

  const severitySummary = useMemo(() => {
    const summary = data.vaSeveritySummary?.summary;
    if (!summary || typeof summary !== 'object') return [];
    return [
      { name: 'Critical', value: Number(summary.critical) || 0, fill: SEVERITY_COLORS.critical },
      { name: 'High', value: Number(summary.high) || 0, fill: SEVERITY_COLORS.high },
      { name: 'Medium', value: Number(summary.medium) || 0, fill: SEVERITY_COLORS.medium },
      { name: 'Low', value: Number(summary.low) || 0, fill: SEVERITY_COLORS.low },
      { name: 'Info', value: Number(summary.informational) || 0, fill: SEVERITY_COLORS.informational },
    ].filter((row) => row.value > 0);
  }, [data.vaSeveritySummary]);

  const timelineSeries = useMemo(() => {
    const points = data.vaScannerTimeline?.points;
    if (!Array.isArray(points)) return [];
    return points.map((p) => ({
      date: p?.date ?? '',
      total: Number(p?.total) || 0,
      network: Number(p?.network) || 0,
      ssl: Number(p?.ssl) || 0,
      web: Number(p?.web) || 0,
      os: Number(p?.os) || 0,
      db: Number(p?.db) || 0,
      container: Number(p?.container) || 0,
      fuzzing: Number(p?.fuzzing) || 0,
      api: Number(p?.api) || 0,
    }));
  }, [data.vaScannerTimeline]);

  const topAssets = useMemo(() => {
    const scanners = data.vaTopVulnerableAssets?.scanners;
    if (!scanners || typeof scanners !== 'object') return [];

    const byAsset = new Map();
    Object.values(scanners).forEach((list) => {
      if (!Array.isArray(list)) return;
      list.forEach((row) => {
        const asset = row?.asset;
        if (!asset) return;
        const prev = byAsset.get(asset) || 0;
        byAsset.set(asset, prev + (Number(row?.total) || 0));
      });
    });

    return Array.from(byAsset.entries())
      .map(([asset, total]) => ({ asset, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [data.vaTopVulnerableAssets]);

  const hasError =
    errors.vaScannerSummary ||
    errors.vaScannerTimeline ||
    errors.vaSeveritySummary ||
    errors.vaTopVulnerableAssets;

  return (
    <div className="space-y-2 theme-text-primary">
      {hasError ? (
        <div className="text-[10px] text-rose-500 dark:text-rose-400 space-y-0.5">
          {errors.vaScannerSummary ? (
            <p title={errors.vaScannerSummary}>Scan KPIs: {errors.vaScannerSummary}</p>
          ) : null}
          {errors.vaSeveritySummary ? (
            <p title={errors.vaSeveritySummary}>Severity: {errors.vaSeveritySummary}</p>
          ) : null}
          {errors.vaTopVulnerableAssets ? (
            <p title={errors.vaTopVulnerableAssets}>Top assets: {errors.vaTopVulnerableAssets}</p>
          ) : null}
          {errors.vaScannerTimeline ? (
            <p title={errors.vaScannerTimeline}>Timeline: {errors.vaScannerTimeline}</p>
          ) : null}
        </div>
      ) : null}

      <KpiRow>
        <KpiTile
          label="Total scans"
          value={loading ? '…' : fmtCount(scanStats.totalScans)}
          accent="sky"
        />
        <KpiTile
          label="Secure scans"
          value={loading ? '…' : fmtCount(scanStats.secureScans)}
          accent="emerald"
        />
        <KpiTile
          label="Failed scans"
          value={loading ? '…' : fmtCount(scanStats.failedScans)}
          accent="rose"
        />
        <KpiTile
          label="Scheduled scans"
          value={loading ? '…' : fmtCount(scanStats.scheduledScans)}
          accent="amber"
        />
      </KpiRow>

      <ChartGrid>
        <ChartCard title="Severity distribution">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={severitySummary}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={54}
                >
                  {severitySummary.map((e) => (
                    <Cell key={e.name} fill={e.fill} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, name) => [Number(v).toLocaleString(), name]} />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>

        <ChartCard title="Top vulnerable assets">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topAssets}
                layout="vertical"
                margin={{ top: 4, right: 8, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" horizontal={false} />
                <XAxis type="number" tick={axisTickStyle} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="asset"
                  width={72}
                  tick={axisTickStyle}
                  tickFormatter={(v) =>
                    typeof v === 'string' && v.length > 14 ? `${v.slice(0, 12)}…` : v
                  }
                />
                <Tooltip
                  formatter={(v) => [Number(v).toLocaleString(), 'Findings']}
                  labelFormatter={(label) => label}
                />
                <Bar dataKey="total" fill="#f97316" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>

        <ChartCard title="Scan timeline">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timelineSeries} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis
                  dataKey="date"
                  tick={axisTickStyle}
                  tickFormatter={formatTimelineLabel}
                  minTickGap={12}
                />
                <YAxis tick={axisTickStyle} width={28} allowDecimals={false} />
                <Tooltip
                  labelFormatter={(d) => (typeof d === 'string' ? d.slice(0, 10) : d)}
                  formatter={(v) => [Number(v).toLocaleString(), 'Scans']}
                />
                <Line
                  type="monotone"
                  dataKey="total"
                  stroke="#22c55e"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
      </ChartGrid>
    </div>
  );
}

export default TbVaDashboard;
