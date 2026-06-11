import DashboardCard from "./DashboardCard";
import {
  DASHBOARD_CARD_TITLE,
  DASHBOARD_CHART,
  DASHBOARD_TAG,
  DASHBOARD_TEXT_MUTED,
  DASHBOARD_TEXT_SECONDARY,
  getDashboardTooltipStyle,
  isDashboardDarkMode,
} from "./dashboardTheme";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const formatPeriodBadge = (period) => {
  if (period === "7d") return "Weekly";
  if (period === "today") return "Today";
  if (!period) return "";
  return period.charAt(0).toUpperCase() + period.slice(1);
};

const ChartLegendLine = ({ color, label, dashed = false }) => (
  <div className={`flex items-center gap-2 text-xs ${DASHBOARD_TEXT_SECONDARY}`}>
    <span
      className={`h-0.5 w-4 rounded ${dashed ? "border-t border-dashed" : ""}`}
      style={
        dashed
          ? { borderColor: color }
          : { backgroundColor: color }
      }
    />
    {label}
  </div>
);

const ConnectionTrendsByProtocolChart = ({ series = [], period = "today" }) => {
  const isDark = isDashboardDarkMode();
  const chartData = Array.isArray(series) ? series : [];

  if (!chartData.length) {
    return (
      <DashboardCard className="h-full px-5 py-4">
        <h3 className={DASHBOARD_CARD_TITLE}>Connection Trends by Protocol</h3>
        <p className={`mt-8 text-sm ${DASHBOARD_TEXT_MUTED}`}>
          No connection trend data available.
        </p>
      </DashboardCard>
    );
  }

  return (
    <DashboardCard className="h-full px-5 py-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className={DASHBOARD_CARD_TITLE}>Connection Trends by Protocol</h3>
        <span className={DASHBOARD_TAG.neutral}>{formatPeriodBadge(period)}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4">
        <ChartLegendLine color={DASHBOARD_CHART.protocolTotal} label="Total" />
        <ChartLegendLine color={DASHBOARD_CHART.protocolSsh} label="SSH" />
        <ChartLegendLine color={DASHBOARD_CHART.protocolRdp} label="RDP" />
      </div>

      <div className="mt-2 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid
              stroke={isDark ? DASHBOARD_CHART.grid : DASHBOARD_CHART.gridLight}
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="time"
              tick={{
                fontSize: 10,
                fill: isDark ? DASHBOARD_CHART.axis : DASHBOARD_CHART.axisLight,
              }}
              tickMargin={8}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{
                fontSize: 10,
                fill: isDark ? DASHBOARD_CHART.axis : DASHBOARD_CHART.axisLight,
              }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
            />
            <Tooltip
              contentStyle={getDashboardTooltipStyle(isDark)}
              labelStyle={{
                color: isDark ? DASHBOARD_CHART.tooltipLabel : "#0f172a",
              }}
            />
            <Line
              type="monotone"
              dataKey="total"
              name="Total"
              stroke={DASHBOARD_CHART.protocolTotal}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: DASHBOARD_CHART.protocolTotal }}
            />
            <Line
              type="monotone"
              dataKey="ssh"
              name="SSH"
              stroke={DASHBOARD_CHART.protocolSsh}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: DASHBOARD_CHART.protocolSsh }}
            />
            <Line
              type="monotone"
              dataKey="rdp"
              name="RDP"
              stroke={DASHBOARD_CHART.protocolRdp}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: DASHBOARD_CHART.protocolRdp }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </DashboardCard>
  );
};

export default ConnectionTrendsByProtocolChart;
