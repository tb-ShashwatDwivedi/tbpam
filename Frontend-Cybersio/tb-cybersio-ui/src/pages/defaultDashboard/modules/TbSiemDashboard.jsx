import React, { useMemo } from 'react';
import { useSharedUser } from '@tb/cybersio-platform-shared';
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
  Area,
  AreaChart,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  KpiTile,
  KpiRow,
  ChartCard,
  ChartBox,
  chartMargins,
  axisTickStyle,
  dashboardDonutChartMargin,
  dashboardDonutChartBoxClassName,
  DashboardDonutLegend,
} from '../shared/DashboardPrimitives';
import { useDashboard } from '../../../hooks/useDashboard';

const FIM_PIE_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#0ea5e9', '#8b5cf6'];

const ALERT_LEVEL_COLORS = [
  '#3BA3C6',
  '#C68642',
  '#F6D155',
  '#6EC1B2',
  '#F57F17',
  '#A25DDC',
  '#FFB74D',
  '#81C784',
  '#FFD166',
  '#C94C4C',
];

function fmtCount(v, loading) {
  if (loading) return '…';
  if (v == null || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString();
}

/** SIEM aggs: `{ key, doc_count }[]` */
function normalizeKeyCount(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) => ({
      key: String(row?.key ?? row?.name ?? '').trim(),
      count: Number(row?.doc_count ?? row?.value ?? 0) || 0,
    }))
    .filter((row) => row.key);
}

/** API: `{ date, "3": n, "5": n, ... }` per bucket (rule.level → doc_count). */
function normalizeAlertLevelEvolution(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    const point = {
      date: row?.date ?? row?.key_as_string ?? row?.key ?? '',
    };

    Object.entries(row || {}).forEach(([key, value]) => {
      if (key === 'date' || key === 'key_as_string' || key === 'key') return;
      if (key === 'doc_count' || key === 'value') return;
      const num = Number(value);
      if (!Number.isNaN(num)) point[key] = num;
    });

    // Legacy single-series shape
    if (Object.keys(point).length === 1) {
      point.count = Number(row?.doc_count ?? row?.value ?? 0) || 0;
    }

    return point;
  });
}

function formatDateAxisLabel(date) {
  if (typeof date !== 'string' || !date) return date ?? '';
  if (date.includes('T')) return date.slice(5, 10);
  return date.length > 10 ? date.slice(0, 10) : date;
}

function AlertLevelTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  const rows = payload
    .filter((entry) => (Number(entry.value) || 0) > 0)
    .sort((a, b) => Number(a.dataKey) - Number(b.dataKey));

  if (rows.length === 0) return null;

  return (
    <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-[11px] shadow-lg dark:border-slate-600 dark:bg-slate-900">
      <p className="mb-1.5 font-semibold text-slate-900 dark:text-slate-100">
        {formatDateAxisLabel(label)}
      </p>
      <div className="space-y-0.5">
        {rows.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              Level {entry.dataKey}
            </span>
            <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TbSiemDashboard() {
  const { siemEps } = useSharedUser();
  const { threatHuntingDashboardData, data, errors, loading } = useDashboard();

  const threatResult =
    threatHuntingDashboardData?.result &&
    typeof threatHuntingDashboardData.result === 'object'
      ? threatHuntingDashboardData.result
      : {};

  const agentsSummary =
    data.siemAgentsSummary && typeof data.siemAgentsSummary === 'object'
      ? data.siemAgentsSummary
      : {};

  const topMitreRaw =
    data.siemTopMitre && typeof data.siemTopMitre === 'object' ? data.siemTopMitre : {};

  const fimRaw = data.siemFimEvents && typeof data.siemFimEvents === 'object' ? data.siemFimEvents : {};

  const mitreBarData = useMemo(() => {
    const rows =
      topMitreRaw.Top_10_MitreAttacks ?? threatHuntingDashboardData?.Top_10_MitreAttacks;
    return normalizeKeyCount(rows);
  }, [topMitreRaw.Top_10_MitreAttacks, threatHuntingDashboardData?.Top_10_MitreAttacks]);

  const topAgentsData = useMemo(() => {
    const rows = topMitreRaw.Top_5_Agents ?? threatHuntingDashboardData?.Top_5_Agents;
    return normalizeKeyCount(rows);
  }, [topMitreRaw.Top_5_Agents, threatHuntingDashboardData?.Top_5_Agents]);

  const alertLevelSeries = useMemo(
    () =>
      normalizeAlertLevelEvolution(
        threatHuntingDashboardData?.Top_10_Alert_level_evolution
          ?? threatHuntingDashboardData?.result?.Top_10_Alert_level_evolution,
      ),
    [
      threatHuntingDashboardData?.Top_10_Alert_level_evolution,
      threatHuntingDashboardData?.result?.Top_10_Alert_level_evolution,
    ],
  );

  const alertLevelKeys = useMemo(() => {
    if (!alertLevelSeries.length) return [];
    return Object.keys(alertLevelSeries[0])
      .filter((key) => key !== 'date' && /^\d+$/.test(String(key)))
      .filter((key) => alertLevelSeries.some((row) => (Number(row[key]) || 0) > 0))
      .sort((a, b) => Number(a) - Number(b));
  }, [alertLevelSeries]);

  const alertLevelYMax = useMemo(() => {
    if (!alertLevelSeries.length || !alertLevelKeys.length) return 10;
    const peak = alertLevelSeries.reduce((max, row) => {
      const total = alertLevelKeys.reduce((sum, key) => sum + (Number(row[key]) || 0), 0);
      return Math.max(max, total);
    }, 0);
    return peak === 0 ? 10 : Math.ceil(peak * 1.12);
  }, [alertLevelSeries, alertLevelKeys]);

  const fimPieData = useMemo(() => {
    const rows = normalizeKeyCount(fimRaw.eventCounts);
    if (rows.length === 0) return [];
    return rows.map((row, i) => ({
      name: row.key,
      value: row.count,
      fill: FIM_PIE_COLORS[i % FIM_PIE_COLORS.length],
    }));
  }, [fimRaw.eventCounts]);

  const sourceHealthPieData = useMemo(() => {
    const slices = [
      { name: 'Active', value: Number(agentsSummary.active) || 0, fill: '#22c55e' },
      { name: 'Pending', value: Number(agentsSummary.pending) || 0, fill: '#f59e0b' },
      { name: 'Disconnected', value: Number(agentsSummary.disconnected) || 0, fill: '#ef4444' },
      {
        name: 'Never connected',
        value: Number(agentsSummary.never_connected) || 0,
        fill: '#64748b',
      },
    ].filter((s) => s.value > 0);
    if (slices.length > 0) return slices;
    return [{ name: 'No agents', value: 1, fill: '#e2e8f0' }];
  }, [agentsSummary]);

  const epsLive = siemEps?.currentEPS != null ? Number(siemEps.currentEPS) : null;
  const licenseMaxEps = parseFloat(siemEps?.licenseMaxEPS || 0);
  const breach =
    !!siemEps?.isBreach ||
    (licenseMaxEps > 0 && epsLive != null && epsLive > licenseMaxEps);
  const epsDisplay = epsLive != null ? String(Math.round(epsLive)) : '—';

  const apiErrors = [
    errors.threatHunting && { label: 'Threat hunting', message: errors.threatHunting },
    errors.siemAgentsSummary && { label: 'Agent summary', message: errors.siemAgentsSummary },
    errors.siemTopMitre && { label: 'MITRE & agents', message: errors.siemTopMitre },
    errors.siemFimEvents && { label: 'FIM events', message: errors.siemFimEvents },
  ].filter(Boolean);

  return (
    <div className="space-y-2 theme-text-primary">
      <div className="flex justify-end">
        {siemEps == null ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded theme-bg-secondary theme-text-secondary border theme-border-primary">
            EPS unavailable
          </span>
        ) : breach ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40">
            Threshold breach
          </span>
        ) : (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30">
            Within threshold
          </span>
        )}
      </div>

      {apiErrors.length > 0 && (
        <div className="text-[10px] text-rose-500 dark:text-rose-400 space-y-0.5">
          {apiErrors.map((err) => (
            <p key={err.label} title={err.message}>
              {err.label}: {err.message}
            </p>
          ))}
        </div>
      )}

      <KpiRow cols={5}>
        <KpiTile label="EPS" value={epsDisplay} accent={breach ? 'amber' : 'emerald'} />
        <KpiTile
          label="Total events"
          value={fmtCount(threatResult.Total, loading)}
          accent="sky"
        />
        <KpiTile
          label="Level 12+ alerts"
          value={fmtCount(threatResult.Level_12_or_above_alerts, loading)}
          accent="rose"
        />
        <KpiTile
          label="Auth failures"
          value={fmtCount(threatResult.Authentication_failure, loading)}
          accent="amber"
        />
        <KpiTile
          label="Auth success"
          value={fmtCount(threatResult.Authentication_success, loading)}
          accent="emerald"
        />
      </KpiRow>

      <div className="space-y-1.5 w-full">
        {/* <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 w-full">
          <ChartCard title="Top 10 MITRE ATT&CK" className="w-full min-w-0">
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mitreBarData} margin={chartMargins}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis
                    dataKey="key"
                    tick={axisTickStyle}
                    interval={0}
                    angle={mitreBarData.length > 6 ? -35 : 0}
                    textAnchor={mitreBarData.length > 6 ? 'end' : 'middle'}
                    height={mitreBarData.length > 6 ? 48 : 28}
                  />
                  <YAxis tick={axisTickStyle} width={32} allowDecimals={false} />
                  <Tooltip formatter={(v) => [v, 'Count']} />
                  <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} name="Alerts" />
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          </ChartCard>

          <ChartCard title="Top 5 agents" className="w-full min-w-0">
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topAgentsData}
                  layout="vertical"
                  margin={{ top: 4, right: 8, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" horizontal={false} />
                  <XAxis type="number" tick={axisTickStyle} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="key"
                    width={72}
                    tick={axisTickStyle}
                  />
                  <Tooltip formatter={(v) => [v, 'Alerts']} />
                  <Bar dataKey="count" fill="#0ea5e9" radius={[0, 4, 4, 0]} name="Alerts" />
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          </ChartCard>
        </div> */}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 w-full">
          <ChartCard title="Top 10 alert level evolution" className="w-full min-w-0">
            <ChartBox className="!h-[200px] !min-h-[200px]">
              {alertLevelSeries.length > 0 && alertLevelKeys.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={alertLevelSeries}
                    margin={{ top: 4, right: 8, left: 4, bottom: 28 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                    <XAxis
                      dataKey="date"
                      tick={axisTickStyle}
                      tickFormatter={formatDateAxisLabel}
                      minTickGap={8}
                      angle={alertLevelSeries.length > 10 ? -30 : 0}
                      textAnchor={alertLevelSeries.length > 10 ? 'end' : 'middle'}
                      height={alertLevelSeries.length > 10 ? 40 : 28}
                    />
                    <YAxis
                      domain={[0, alertLevelYMax]}
                      tick={axisTickStyle}
                      width={36}
                      allowDecimals={false}
                      tickCount={5}
                    />
                    <Tooltip content={<AlertLevelTooltip />} />
                    <Legend
                      verticalAlign="bottom"
                      align="center"
                      iconType="circle"
                      iconSize={8}
                      wrapperStyle={{ fontSize: 10, lineHeight: '14px', paddingTop: 4 }}
                      formatter={(value) => `Level ${value}`}
                    />
                    {alertLevelKeys.map((key, idx) => (
                      <Area
                        key={key}
                        type="monotone"
                        dataKey={key}
                        stackId="alertLevels"
                        stroke={ALERT_LEVEL_COLORS[idx % ALERT_LEVEL_COLORS.length]}
                        fill={ALERT_LEVEL_COLORS[idx % ALERT_LEVEL_COLORS.length]}
                        fillOpacity={0.82}
                        strokeWidth={1.5}
                        name={key}
                      />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm theme-text-secondary">
                  No data available for this range
                </div>
              )}
            </ChartBox>
          </ChartCard>

          <ChartCard title="FIM events by action" className="w-full min-w-0">
            <ChartBox className={dashboardDonutChartBoxClassName}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart margin={dashboardDonutChartMargin}>
                  <Pie
                    data={
                      fimPieData.length > 0
                        ? fimPieData
                        : [{ name: 'No data', value: 1, fill: '#e2e8f0' }]
                    }
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={34}
                    outerRadius={50}
                    paddingAngle={2}
                    stroke="#ffffff"
                    strokeWidth={2}
                  >
                    {(fimPieData.length > 0
                      ? fimPieData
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
        </div>

        <ChartCard title="Source health monitoring" className="w-full md:col-span-2">
          <ChartBox className={`${dashboardDonutChartBoxClassName} max-w-md mx-auto`}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart margin={dashboardDonutChartMargin}>
                <Pie
                  data={sourceHealthPieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="48%"
                  innerRadius={34}
                  outerRadius={50}
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={2}
                >
                  {sourceHealthPieData.map((e) => (
                    <Cell key={e.name} fill={e.fill} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, n) => [v, n]} />
                <Legend content={<DashboardDonutLegend />} verticalAlign="bottom" />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
      </div>
    </div>
  );
}

export default TbSiemDashboard;
