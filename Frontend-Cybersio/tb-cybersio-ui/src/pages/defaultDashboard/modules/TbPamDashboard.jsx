import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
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
import { useDashboard, getTimeframeDateBounds } from '../../../hooks/useDashboard';



const PAM_KPI_KEYS = {
  privilegedAccounts: 'Total Privileged Accounts',
  approvedRequests: 'Approved Requests',
  deniedRequests: 'Denied Requests',
  sessionRecording: 'Session Recording Coverage',
  dormantPrivileged: 'Dormant Privileged Accounts',
};

function fmtCount(v, loading) {
  if (loading) return '…';
  if (v == null || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString();
}

function fmtPercent(v, loading) {
  if (loading) return '…';
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : '—';
}

function buildPamKpiByName(kpis) {
  const map = {};
  if (!Array.isArray(kpis)) return map;
  kpis.forEach((k) => {
    if (k?.name) map[k.name] = k;
  });
  return map;
}

const GOVERNANCE_STATUS_META = {
  approved: { name: 'Approved', fill: '#22c55e' },
  pending: { name: 'Pending', fill: '#f59e0b' },
  rejected: { name: 'Rejected', fill: '#ef4444' },
};

function findPamGraph(graphs, graphName) {
  if (!Array.isArray(graphs)) return null;
  return graphs.find((g) => g?.graph_name === graphName) ?? null;
}

function formatPamTimeAxis(time) {
  if (typeof time !== 'string' || !time) return time ?? '';
  if (time.includes('T')) return time.slice(5, 10);
  return time.length >= 10 ? time.slice(5, 10) : time;
}

function formatPamTimeTooltip(time) {
  if (typeof time !== 'string' || !time) return time ?? '';
  if (time.includes('T')) return time.slice(0, 10);
  return time.length >= 10 ? time.slice(0, 10) : time;
}

function TbPamDashboard() {
  const { data, errors, loading, timeframeId } = useDashboard();
  const pamGraphsError = errors.pamKpiGraphs;
  const pamKpisError = errors.pamKpis;

  const pamKpiByName = useMemo(() => {
    const raw = data.pamKpis;
    const list = raw && Array.isArray(raw.kpis) ? raw.kpis : [];
    return buildPamKpiByName(list);
  }, [data.pamKpis]);

  const pamGraphs = useMemo(() => {
    const raw = data.pamKpiGraphs;
    if (raw && Array.isArray(raw.graphs)) return raw.graphs;
    return [];
  }, [data.pamKpiGraphs]);

  const sessionSeries = useMemo(() => {
    const graph = findPamGraph(pamGraphs, 'Privileged Session Activity');
    const points = graph?.data;
    if (!Array.isArray(points)) return [];
    const { start, end } = getTimeframeDateBounds(timeframeId);
    const startMs = start.getTime();
    const endMs = end.getTime();
    return points
      .filter((row) => {
        const t = Date.parse(row?.time);
        return !Number.isNaN(t) && t >= startMs && t <= endMs;
      })
      .map((row) => ({
        time: row?.time ?? '',
        count: Number(row?.count) || 0,
      }));
  }, [pamGraphs, timeframeId]);

  const governancePieData = useMemo(() => {
    const graph = findPamGraph(pamGraphs, 'Access Governance Analytics');
    const rows = graph?.data;
    if (!Array.isArray(rows)) return [];
    const slices = rows
      .map((row) => {
        const status = String(row?.approval_status ?? '').toLowerCase();
        const meta = GOVERNANCE_STATUS_META[status];
        const count = Number(row?.count) || 0;
        if (!meta || count <= 0) return null;
        return { name: meta.name, value: count, fill: meta.fill };
      })
      .filter(Boolean);
    if (slices.length > 0) return slices;
    return [{ name: 'No data', value: 1, fill: '#e2e8f0' }];
  }, [pamGraphs]);

  return (
    <div className="space-y-2 theme-text-primary">
      {(pamGraphsError || pamKpisError) && (
        <div className="text-[10px] text-rose-500 dark:text-rose-400 space-y-0.5">
          {pamKpisError ? <p title={pamKpisError}>PAM KPIs: {pamKpisError}</p> : null}
          {pamGraphsError ? <p title={pamGraphsError}>PAM charts: {pamGraphsError}</p> : null}
        </div>
      )}

      <KpiRow cols={5}>
        <KpiTile
          label="Privileged accounts"
          value={fmtCount(pamKpiByName[PAM_KPI_KEYS.privilegedAccounts]?.value, loading)}
          accent="violet"
        />
        <KpiTile
          label="Approved requests"
          value={fmtCount(pamKpiByName[PAM_KPI_KEYS.approvedRequests]?.value, loading)}
          accent="emerald"
        />
        <KpiTile
          label="Denied requests"
          value={fmtCount(pamKpiByName[PAM_KPI_KEYS.deniedRequests]?.value, loading)}
          accent="rose"
        />
        <KpiTile
          label="Session recording %"
          value={fmtPercent(pamKpiByName[PAM_KPI_KEYS.sessionRecording]?.value, loading)}
          accent="sky"
        />
        <KpiTile
          label="Dormant privileged"
          value={fmtCount(pamKpiByName[PAM_KPI_KEYS.dormantPrivileged]?.value, loading)}
          accent="amber"
        />
      </KpiRow>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 w-full">
        <ChartCard title="Privileged session activity" className="w-full min-w-0">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sessionSeries} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis
                  dataKey="time"
                  tick={axisTickStyle}
                  tickFormatter={formatPamTimeAxis}
                  minTickGap={8}
                  angle={sessionSeries.length > 14 ? -30 : 0}
                  textAnchor={sessionSeries.length > 14 ? 'end' : 'middle'}
                  height={sessionSeries.length > 14 ? 40 : 28}
                />
                <YAxis tick={axisTickStyle} width={32} allowDecimals={false} />
                <Tooltip
                  labelFormatter={formatPamTimeTooltip}
                  formatter={(v) => [v, 'Sessions']}
                />
                <Line
                  type="monotone"
                  dataKey="count"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  name="Sessions"
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        <ChartCard title="Access governance" className="w-full min-w-0">
          <ChartBox className={dashboardDonutChartBoxClassName}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart margin={dashboardDonutChartMargin}>
                <Pie
                  data={governancePieData}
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
                  {governancePieData.map((e) => (
                    <Cell key={e.name} fill={e.fill} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, n) => [v, n]} />
                <Legend content={<DashboardDonutLegend />} verticalAlign="bottom" />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        {/* <ChartCard title="Risk score distribution">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskBuckets} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="range" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} width={22} />
                <Tooltip />
                <Bar dataKey="n" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard> */}
      </div>
    </div>
  );
}

export default TbPamDashboard;
