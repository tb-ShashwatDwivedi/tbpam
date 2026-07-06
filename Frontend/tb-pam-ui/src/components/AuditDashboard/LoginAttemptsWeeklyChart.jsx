import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import DashboardCard from "./DashboardCard";
import {
  ChartGradientDefs,
  ChartHeader,
  ChartLegendDot,
  ChartPlotSurface,
  ChartSummaryPill,
  DashboardChartTooltip,
  formatPeriodBadge,
  useChartTheme,
} from "./AuditChartShared";
import {
  DASHBOARD_CARD_TITLE,
  DASHBOARD_CHART,
  DASHBOARD_TEXT_MUTED,
} from "./dashboardTheme";

const LoginAttemptsTooltip = ({ active, payload, label, isDark }) => {
  if (!active || !payload?.length) return null;

  const linePayload = payload.filter((item) => item.name === "Successful" || item.name === "Failed");
  const tooltipItems = linePayload.length ? linePayload : payload;

  const successful = tooltipItems.find((p) => p.dataKey === "successful")?.value ?? 0;
  const failed = tooltipItems.find((p) => p.dataKey === "failed")?.value ?? 0;
  const total = successful + failed;
  const rate = total ? ((successful / total) * 100).toFixed(1) : "0.0";

  return (
    <DashboardChartTooltip
      active={active}
      payload={tooltipItems}
      label={label}
      isDark={isDark}
      footer={
        <p className="text-[10px] text-gray-500 dark:text-slate-400">
          Total: <span className="font-semibold text-gray-700 dark:text-slate-200">{total}</span>
          {" · "}
          Success rate: <span className="font-semibold text-emerald-500">{rate}%</span>
        </p>
      }
    />
  );
};

const LoginAttemptsWeeklyChart = ({ series = [], period = "7d" }) => {
  const { isDark, axisFill, gridStroke, labelColor } = useChartTheme();
  const chartData = Array.isArray(series) ? series : [];

  const summary = useMemo(() => {
    const totals = chartData.reduce(
      (acc, row) => ({
        successful: acc.successful + (row.successful || 0),
        failed: acc.failed + (row.failed || 0),
      }),
      { successful: 0, failed: 0 },
    );
    const grandTotal = totals.successful + totals.failed;
    const successRate = grandTotal
      ? ((totals.successful / grandTotal) * 100).toFixed(1)
      : "0.0";

    const peakDay = chartData.reduce(
      (max, row) => {
        const dayTotal = (row.successful || 0) + (row.failed || 0);
        return dayTotal > max.total ? { day: row.day, total: dayTotal } : max;
      },
      { day: "—", total: 0 },
    );

    return { ...totals, grandTotal, successRate, peakDay };
  }, [chartData]);

  if (!chartData.length) {
    return (
      <DashboardCard className="h-full px-5 py-4">
        <h3 className={DASHBOARD_CARD_TITLE}>Login Attempts — Last 7 Days</h3>
        <p className={`mt-8 text-sm ${DASHBOARD_TEXT_MUTED}`}>
          No login attempt data available.
        </p>
      </DashboardCard>
    );
  }

  return (
    <DashboardCard className="h-full px-5 py-4">
      <ChartHeader
        title="Login Attempts — Last 7 Days"
        badge={formatPeriodBadge(period)}
        extra={
          summary.peakDay.total > 0 ? (
            <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
              Peak: {summary.peakDay.day}
            </span>
          ) : null
        }
      />

      <div className="mt-3 grid grid-cols-3 gap-2">
        <ChartSummaryPill label="Successful" value={summary.successful} tone="success" />
        <ChartSummaryPill label="Failed" value={summary.failed} tone="danger" />
        <ChartSummaryPill label="Success rate" value={`${summary.successRate}%`} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4">
        <ChartLegendDot color={DASHBOARD_CHART.loginSuccess} label="Successful" />
        <ChartLegendDot color={DASHBOARD_CHART.loginFailed} label="Failed" />
      </div>

      <ChartPlotSurface className="mt-2 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
            <ChartGradientDefs
              gradients={[
                { id: "loginSuccessFill", from: DASHBOARD_CHART.loginSuccess, to: DASHBOARD_CHART.loginSuccess, toOpacity: 0.05 },
                { id: "loginFailedFill", from: DASHBOARD_CHART.loginFailed, to: DASHBOARD_CHART.loginFailed, toOpacity: 0.05 },
              ]}
            />
            <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="day"
              tick={{ fontSize: 10, fill: axisFill }}
              tickMargin={8}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 10, fill: axisFill }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
            />
            <Tooltip
              content={<LoginAttemptsTooltip isDark={isDark} />}
              labelStyle={{ color: labelColor }}
            />
            <Area
              type="monotone"
              dataKey="successful"
              fill="url(#loginSuccessFill)"
              stroke="none"
              isAnimationActive={false}
              tooltipType="none"
            />
            <Area
              type="monotone"
              dataKey="failed"
              fill="url(#loginFailedFill)"
              stroke="none"
              isAnimationActive={false}
              tooltipType="none"
            />
            <Line
              type="monotone"
              dataKey="successful"
              name="Successful"           
              stroke={DASHBOARD_CHART.loginSuccess}
              strokeWidth={2.5}
              dot={{ r: 3, strokeWidth: 2, stroke: isDark ? "#0b0e14" : "#fff", fill: DASHBOARD_CHART.loginSuccess }}
              activeDot={{ r: 5, strokeWidth: 2, stroke: isDark ? "#0b0e14" : "#fff", fill: DASHBOARD_CHART.loginSuccess }}
            />
            <Line
              type="monotone"
              dataKey="failed"
              name="Failed"
              stroke={DASHBOARD_CHART.loginFailed}
              strokeWidth={2.5}
              dot={{ r: 3, strokeWidth: 2, stroke: isDark ? "#0b0e14" : "#fff", fill: DASHBOARD_CHART.loginFailed }}
              activeDot={{ r: 5, strokeWidth: 2, stroke: isDark ? "#0b0e14" : "#fff", fill: DASHBOARD_CHART.loginFailed }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </ChartPlotSurface>
    </DashboardCard>
  );
};

export default LoginAttemptsWeeklyChart;
