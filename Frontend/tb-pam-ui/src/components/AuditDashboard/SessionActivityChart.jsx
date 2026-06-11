import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import DashboardCard from "./DashboardCard";
import { ChartGradientDefs, useChartTheme } from "./AuditChartShared";
import { getSessionActivityRisk } from "./dashboardChartUtils";
import {
  DASHBOARD_CARD_TITLE,
  DASHBOARD_CHART,
  DASHBOARD_CHART_TITLE,
  DASHBOARD_TAG,
  DASHBOARD_TEXT_MUTED,
  DASHBOARD_TEXT_SECONDARY,
} from "./dashboardTheme";

const formatAxisHour = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  const hours = date.getHours();
  const suffix = hours >= 12 ? "pm" : "am";
  const hour12 = hours % 12 || 12;
  return `${hour12}${suffix}`;
};

const formatPeakHour = (iso) => {
  if (!iso) return "—";
  const date = new Date(iso);
  const hours = date.getHours();
  const suffix = hours >= 12 ? "pm" : "am";
  const hour12 = hours % 12 || 12;
  return `${hour12}${suffix}`;
};

const formatTooltipTime = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

const buildChartRows = (todayBuckets = [], yesterdayBuckets = []) => {
  const yesterdayByHour = new Map(
    yesterdayBuckets.map((bucket) => [bucket.hour, bucket.count || 0]),
  );

  return todayBuckets.map((bucket) => ({
    hour: bucket.hour,
    hourLabel: formatAxisHour(bucket.hour),
    tooltipTime: formatTooltipTime(bucket.hour),
    today: bucket.count || 0,
    yesterday: yesterdayByHour.get(bucket.hour) ?? bucket.yesterday_count ?? 0,
  }));
};

const SessionActivityTooltip = ({ active, payload, isDark }) => {
  if (!active || !payload?.length) return null;

  const row = payload[0]?.payload;
  const todayVal = row?.today ?? 0;
  const yesterdayVal = row?.yesterday ?? 0;
  const risk = getSessionActivityRisk(todayVal);

  const riskColor =
    risk.tone === "danger"
      ? "#f43f5e"
      : risk.tone === "warning"
        ? "#f59e0b"
        : "#10b981";

  return (
    <div
      className="rounded-xl border px-3.5 py-2.5 shadow-xl backdrop-blur-md"
      style={{
        backgroundColor: isDark ? "rgba(22, 29, 49, 0.96)" : "rgba(255,255,255,0.97)",
        borderColor: isDark ? "#334155" : "#e2e8f0",
        boxShadow: "0 10px 28px rgba(0,0,0,0.4), 0 0 24px rgba(59,130,246,0.15)",
      }}
    >
      <p className="text-xs font-semibold text-gray-900 dark:text-white">
        {row?.tooltipTime || row?.hourLabel}
      </p>
      <div className="mt-2 space-y-1 text-xs">
        <div className="flex justify-between gap-6">
          <span className="text-gray-500 dark:text-slate-400">Sessions (today)</span>
          <span className="font-bold tabular-nums text-blue-500">{todayVal}</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-gray-500 dark:text-slate-400">Yesterday</span>
          <span className="font-semibold tabular-nums text-gray-600 dark:text-slate-300">
            {yesterdayVal}
          </span>
        </div>
        <div className="flex justify-between gap-6 border-t border-slate-600/30 pt-1.5 dark:border-slate-600/40">
          <span className="text-gray-500 dark:text-slate-400">Activity level</span>
          <span className="font-semibold" style={{ color: riskColor }}>
            {risk.label}
          </span>
        </div>
      </div>
    </div>
  );
};

const SessionActivityChart = ({ buckets, yesterdayBuckets }) => {
  const { isDark, axisFill, gridStroke } = useChartTheme();
  const today = Array.isArray(buckets) ? buckets : [];
  const yesterday = Array.isArray(yesterdayBuckets) ? yesterdayBuckets : [];
  const chartData = buildChartRows(today, yesterday);

  const peakBucket = useMemo(() => {
    if (!chartData.length) return null;
    return chartData.reduce(
      (max, row) => (row.today > max.today ? row : max),
      chartData[0],
    );
  }, [chartData]);

  const yMax = useMemo(() => {
    const maxVal = chartData.reduce(
      (m, row) => Math.max(m, row.today, row.yesterday),
      0,
    );
    return Math.max(4, Math.ceil(maxVal * 1.25));
  }, [chartData]);

  if (!chartData.length) {
    return (
      <DashboardCard className="h-full px-5 py-4">
        <h3 className={DASHBOARD_CARD_TITLE}>Session Activity — Last 24 Hours</h3>
        <p className={`mt-8 text-sm ${DASHBOARD_TEXT_MUTED}`}>
          No session activity in the last 24 hours.
        </p>
      </DashboardCard>
    );
  }

  return (
    <DashboardCard className="h-full px-5 py-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className={DASHBOARD_CHART_TITLE}>Session Activity — Last 24 Hours</h3>
        <div className="flex shrink-0 items-center gap-2">
          <span className={DASHBOARD_TAG.neutral}>Hourly</span>
          <span className={DASHBOARD_TAG.peak}>
            Peak: {formatPeakHour(peakBucket?.hour)}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-4 text-xs">
        <div className={`flex items-center gap-2 ${DASHBOARD_TEXT_SECONDARY}`}>
          <span
            className="h-0.5 w-5 rounded-full"
            style={{
              backgroundColor: DASHBOARD_CHART.today,
              boxShadow: `0 0 8px ${DASHBOARD_CHART.today}88`,
            }}
          />
          Today
        </div>
        <div className={`flex items-center gap-2 ${DASHBOARD_TEXT_MUTED}`}>
          <span
            className="h-0.5 w-5 rounded border-t border-dashed"
            style={{ borderColor: DASHBOARD_CHART.yesterday }}
          />
          Yesterday
        </div>
      </div>

      <div className="relative mt-3 h-60">
        <div
          className="pointer-events-none absolute inset-0 rounded-xl opacity-60"
          style={{
            background:
              "linear-gradient(180deg, rgba(59,130,246,0.06) 0%, transparent 45%, transparent 100%)",
          }}
          aria-hidden
        />
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 12, right: 12, left: -8, bottom: 0 }}>
            <ChartGradientDefs
              gradients={[
                { id: "sessionToday", from: DASHBOARD_CHART.today, to: "#1d4ed8" },
              ]}
            />
            <CartesianGrid
              stroke={gridStroke}
              strokeDasharray="3 3"
              vertical={false}
              strokeOpacity={0.35}
            />
            <XAxis
              dataKey="hourLabel"
              tick={{ fontSize: 10, fill: axisFill }}
              tickMargin={8}
              axisLine={false}
              tickLine={false}
              interval={chartData.length > 8 ? 3 : 1}
            />
            <YAxis
              tick={{ fontSize: 10, fill: axisFill }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              domain={[0, yMax]}
            />
            <Tooltip
              content={(props) => <SessionActivityTooltip {...props} isDark={isDark} />}
              cursor={{
                stroke: DASHBOARD_CHART.today,
                strokeWidth: 1,
                strokeDasharray: "4 4",
                strokeOpacity: 0.5,
              }}
            />
            {peakBucket?.hourLabel ? (
              <ReferenceLine
                x={peakBucket.hourLabel}
                stroke={DASHBOARD_CHART.peak}
                strokeDasharray="4 4"
                strokeOpacity={0.7}
              />
            ) : null}
            <Area
              type="monotone"
              dataKey="today"
              name="Sessions"
              stroke="none"
              fill="url(#sessionToday)"
              isAnimationActive
              animationDuration={1200}
              animationEasing="ease-out"
            />
            <Line
              type="monotone"
              dataKey="today"
              name="Today"
              stroke={DASHBOARD_CHART.today}
              strokeWidth={2.5}
              dot={(props) => {
                const { cx, cy, payload } = props;
                if (!payload?.today) return null;
                return (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={payload.today === peakBucket?.today ? 5 : 3}
                    fill={DASHBOARD_CHART.today}
                    stroke="#0b0e14"
                    strokeWidth={1.5}
                    style={{
                      filter: `drop-shadow(0 0 6px ${DASHBOARD_CHART.today})`,
                    }}
                  />
                );
              }}
              activeDot={{
                r: 6,
                fill: DASHBOARD_CHART.today,
                stroke: "#fff",
                strokeWidth: 2,
                style: { filter: `drop-shadow(0 0 10px ${DASHBOARD_CHART.today})` },
              }}
              isAnimationActive
              animationDuration={1200}
            />
            <Line
              type="monotone"
              dataKey="yesterday"
              name="Yesterday"
              stroke={DASHBOARD_CHART.yesterday}
              strokeWidth={1.5}
              strokeDasharray="5 5"
              strokeOpacity={0.65}
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </DashboardCard>
  );
};

export default SessionActivityChart;
