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
  Area,
  AreaChart,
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

function fmtCount(v, loading) {
  if (loading) return '…';
  if (v == null || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString();
}

/** ISO `time_bucket` → compact axis label (MM-DD). */
function formatTimeBucketLabel(bucket) {
  if (bucket == null || bucket === '') return '';
  const s = String(bucket);
  if (s.includes('T')) return s.slice(5, 10);
  if (s.length >= 10) return s.slice(5, 10);
  return s;
}

/** ISO `time_bucket` → readable tooltip date (YYYY-MM-DD). */
function formatTimeBucketTooltip(bucket) {
  if (bucket == null || bucket === '') return '';
  const s = String(bucket);
  if (s.includes('T')) return s.slice(0, 10);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

const riskTrend = [
  { t: 'W1', avg: 38 },
  { t: 'W2', avg: 41 },
  { t: 'W3', avg: 36 },
  { t: 'W4', avg: 44 },
  { t: 'W5', avg: 39 },
];

const riskBins = [
  { bin: '0–10', n: 120 },
  { bin: '11–25', n: 86 },
  { bin: '26–40', n: 42 },
  { bin: '41–60', n: 18 },
  { bin: '61+', n: 7 },
];

const anomalyTypes = [
  { name: 'Impossible travel', value: 22 },
  { name: 'Off-hours login', value: 18 },
  { name: 'Data spike', value: 14 },
  { name: 'Peer anomaly', value: 11 },
];

const baselineTrend = [
  { t: '1', d: 8 },
  { t: '2', d: 12 },
  { t: '3', d: 6 },
  { t: '4', d: 15 },
  { t: '5', d: 9 },
  { t: '6', d: 11 },
];

function toUebaCount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function TbUebaDashboard() {
  const { data, errors, loading } = useDashboard();
  const highRisk =
    data.uebaHighRiskUsers && typeof data.uebaHighRiskUsers === 'object' ? data.uebaHighRiskUsers : {};
  const highRiskError = errors.uebaHighRiskUsers;
  const anomalyTrendError = errors.uebaAnomalyTrend;
  const totalAnomaliesError = errors.uebaTotalAnomalies;
  const baselineCategoryError = errors.uebaBaselineAnomalyCategory;

  const anomalyDetectionRate = useMemo(() => {
    const payload = data.uebaTotalAnomalies;
    if (payload == null) return null;
    if (typeof payload === 'number') return toUebaCount(payload);
    if (typeof payload === 'object') {
      return toUebaCount(
        payload.total_anomalies ?? payload.totalAnomalies ?? payload.count ?? payload.value,
      );
    }
    return null;
  }, [data.uebaTotalAnomalies]);

  const baselineDeviations = useMemo(() => {
    const rows = data.uebaBaselineAnomalyCategory;
    if (!Array.isArray(rows)) return null;
    return rows.reduce(
      (sum, row) =>
        sum +
        (toUebaCount(row?.anomaly_count ?? row?.count ?? row?.value ?? row?.anomaly) ?? 0),
      0,
    );
  }, [data.uebaBaselineAnomalyCategory]);

  const anomalyTrendSeries = useMemo(() => {
    const series = data.uebaAnomalyTrend;
    if (!Array.isArray(series)) return [];
    return series.map((row) => ({
      time_bucket: row?.time_bucket ?? '',
      total_anomalies: Number(row?.total_anomalies) || 0,
    }));
  }, [data.uebaAnomalyTrend]);

  return (
    <div className="space-y-2 theme-text-primary">
      {(highRiskError ||
        anomalyTrendError ||
        totalAnomaliesError ||
        baselineCategoryError) && (
        <div className="text-[10px] text-rose-500 dark:text-rose-400 space-y-0.5">
          {highRiskError ? <p title={highRiskError}>High-risk users: {highRiskError}</p> : null}
          {totalAnomaliesError ? (
            <p title={totalAnomaliesError}>Anomaly detection rate: {totalAnomaliesError}</p>
          ) : null}
          {baselineCategoryError ? (
            <p title={baselineCategoryError}>Baseline deviations: {baselineCategoryError}</p>
          ) : null}
          {anomalyTrendError ? <p title={anomalyTrendError}>Anomaly trend: {anomalyTrendError}</p> : null}
        </div>
      )}

      <KpiRow>
        <KpiTile
          label="High-risk users"
          value={fmtCount(highRisk.high_risk_users, loading)}
          accent="rose"
        />
        <KpiTile
          label="Anomaly detection rate"
          value={fmtCount(anomalyDetectionRate, loading)}
          accent="violet"
        />
        <KpiTile
          label="Baseline deviations"
          value={fmtCount(baselineDeviations, loading)}
          accent="amber"
        />
      </KpiRow>

      <ChartGrid>
        {/* <ChartCard title="Risk score trend">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={riskTrend} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="t" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} width={22} />
                <Tooltip formatter={(v) => [v, 'Avg risk']} />
                <Line type="monotone" dataKey="avg" stroke="#f43f5e" strokeWidth={2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        <ChartCard title="User risk distribution">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskBins} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="bin" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} width={22} />
                <Tooltip formatter={(v) => [v, 'Users']} />
                <Bar dataKey="n" fill="#fb7185" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard> */}
        <ChartCard title="Anomaly trend" className="w-full md:col-span-3">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={anomalyTrendSeries} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis
                  dataKey="time_bucket"
                  tick={axisTickStyle}
                  tickFormatter={formatTimeBucketLabel}
                  minTickGap={8}
                  angle={anomalyTrendSeries.length > 12 ? -30 : 0}
                  textAnchor={anomalyTrendSeries.length > 12 ? 'end' : 'middle'}
                  height={anomalyTrendSeries.length > 12 ? 40 : 28}
                />
                <YAxis tick={axisTickStyle} width={28} allowDecimals={false} />
                <Tooltip
                  labelFormatter={formatTimeBucketTooltip}
                  formatter={(v) => [v, 'Anomalies']}
                />
                <Area
                  type="monotone"
                  dataKey="total_anomalies"
                  stroke="#a855f7"
                  fill="#a855f7"
                  fillOpacity={0.3}
                  name="Anomalies"
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
      </ChartGrid>

      {/* <ChartGrid>
        <ChartCard title="Top anomaly types">
          <ChartBox className="flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={anomalyTypes} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={56}>
                  {anomalyTypes.map((_, i) => (
                    <Cell key={i} fill={['#c084fc', '#818cf8', '#38bdf8', '#4ade80'][i]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        <ChartCard title="Baseline deviation trend">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={baselineTrend} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="t" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} width={22} />
                <Tooltip formatter={(v) => [v, 'Deviations']} />
                <Line type="monotone" dataKey="d" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
      </ChartGrid> */}
    </div>
  );
}

export default TbUebaDashboard;
