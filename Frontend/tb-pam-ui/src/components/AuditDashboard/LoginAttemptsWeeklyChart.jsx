import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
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

  const successful = payload.find((p) => p.dataKey === "successful")?.value ?? 0;
  const failed = payload.find((p) => p.dataKey === "failed")?.value ?? 0;
  const dayTotal = successful + failed;
  const rate = dayTotal ? ((successful / dayTotal) * 100).toFixed(1) : "0.0";

  return (
    <DashboardChartTooltip
      active={active}
      payload={payload}
      label={label}
      isDark={isDark}
      footer={
        <p className="text-[10px] text-gray-500 dark:text-slate-400">
          Success rate: <span className="font-semibold text-emerald-500">{rate}%</span>
          {" · "}
          Total: <span className="font-semibold text-gray-700 dark:text-slate-200">{dayTotal}</span>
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
            <span className="rounded-md border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
              Peak: {summary.peakDay.day}
            </span>
          ) : null
        }
      />

    

      <ChartPlotSurface className="mt-3 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
            <ChartGradientDefs
              gradients={[
                { id: "loginSuccess", from: DASHBOARD_CHART.loginSuccess, to: DASHBOARD_CHART.loginSuccess },
                { id: "loginFailed", from: DASHBOARD_CHART.loginFailed, to: DASHBOARD_CHART.loginFailed },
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
              name="Successful"
              stackId="logins"
              stroke={DASHBOARD_CHART.loginSuccess}
              strokeWidth={2}
              fill="url(#loginSuccess)"
              activeDot={{ r: 5, strokeWidth: 0, fill: DASHBOARD_CHART.loginSuccess }}
            />
            <Area
              type="monotone"
              dataKey="failed"
              name="Failed"
              stackId="logins"
              stroke={DASHBOARD_CHART.loginFailed}
              strokeWidth={2}
              fill="url(#loginFailed)"
              activeDot={{ r: 5, strokeWidth: 0, fill: DASHBOARD_CHART.loginFailed }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </ChartPlotSurface>
    </DashboardCard>
  );
};

export default LoginAttemptsWeeklyChart;
