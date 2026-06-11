import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Minus,
  ShieldAlert,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from "recharts";
import DashboardCard from "./DashboardCard";
import {
  ChartGradientDefs,
  ChartHeader,
  CountUpDisplay,
  MiniSparkline,
  useChartTheme,
} from "./AuditChartShared";
import { buildSparklinePoints } from "./dashboardChartUtils";
import {
  DASHBOARD_CARD_TITLE,
  DASHBOARD_CHART,
  DASHBOARD_TEXT_DIM,
  DASHBOARD_TEXT_MUTED,
  DASHBOARD_TEXT_PRIMARY,
} from "./dashboardTheme";

const RISK_SEGMENTS = [
  {
    key: "allowed",
    label: "Allowed Commands",
    shortLabel: "Allowed",
    color: DASHBOARD_CHART.allowed,
    gradFrom: "#22c55e",
    gradTo: "#16a34a",
    gradId: "riskAllowed",
    icon: CheckCircle2,
    glow: "shadow-emerald-500/30",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    sparkSeed: 1,
  },
  {
    key: "blocked",
    label: "Blocked Commands",
    shortLabel: "Blocked",
    color: DASHBOARD_CHART.blocked,
    gradFrom: "#fbbf24",
    gradTo: "#d97706",
    gradId: "riskBlocked",
    icon: ShieldAlert,
    glow: "shadow-amber-500/30",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    sparkSeed: 2,
  },
  {
    key: "highRisk",
    label: "High Risk",
    shortLabel: "High Risk",
    color: DASHBOARD_CHART.highRisk,
    gradFrom: "#f87171",
    gradTo: "#dc2626",
    gradId: "riskHigh",
    icon: AlertTriangle,
    glow: "shadow-red-500/35",
    border: "border-red-500/35",
    bg: "bg-red-500/10",
    sparkSeed: 3,
  },
];

const getSegmentValues = (commandCountsByType = {}) => {
  const allowed =
    commandCountsByType.allowed ??
    commandCountsByType.normal ??
    0;
  const blocked =
    commandCountsByType.blocked ??
    commandCountsByType.restricted ??
    0;
  const highRisk =
    commandCountsByType.high_risk ??
    commandCountsByType.highRisk ??
    commandCountsByType.malicious ??
    0;

  return { allowed, blocked, highRisk };
};

const computeSecurityScore = (blockedPct, highRiskPct) => {
  const raw = 100 - blockedPct * 0.8 - highRiskPct * 5;
  return Math.min(100, Math.max(0, Math.round(raw)));
};

const getRiskLevel = (score) => {
  if (score >= 80) return { label: "Secure", status: "🟢", tone: "success" };
  if (score >= 50) return { label: "Moderate", status: "🟠", tone: "warning" };
  return { label: "Critical", status: "🔴", tone: "danger" };
};

const renderActiveShape = (props) => {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
  return (
    <Sector
      cx={cx}
      cy={cy}
      innerRadius={innerRadius - 2}
      outerRadius={outerRadius + 10}
      startAngle={startAngle}
      endAngle={endAngle}
      fill={fill}
      cornerRadius={10}
      stroke="rgba(255,255,255,0.2)"
      strokeWidth={1.5}
      style={{ filter: "drop-shadow(0 0 16px rgba(0,0,0,0.5))" }}
    />
  );
};

const RiskPieTooltip = ({ active, payload, isDark }) => {
  if (!active || !payload?.length) return null;

  const entry = payload[0];
  const data = entry.payload;
  if (!data?.value) return null;

  const percent = entry.percent ? (entry.percent * 100).toFixed(1) : "0.0";

  return (
    <div
      className="rounded-xl border px-3.5 py-2.5 shadow-xl backdrop-blur-md"
      style={{
        backgroundColor: isDark ? "rgba(22, 29, 49, 0.96)" : "rgba(255,255,255,0.97)",
        borderColor: isDark ? "#334155" : "#e2e8f0",
        boxShadow: `0 10px 28px rgba(0,0,0,0.4), 0 0 24px ${data.color}44`,
      }}
    >
      <p className="text-xs font-semibold text-gray-900 dark:text-white">{data.label}</p>
      <p className="mt-1 text-sm font-bold tabular-nums text-gray-900 dark:text-white">
        {(data.value || 0).toLocaleString()}{" "}
        <span className="text-xs font-normal text-gray-500 dark:text-slate-400">commands</span>
      </p>
      <p className="mt-0.5 text-xs font-medium" style={{ color: data.color }}>
        {percent}% of total
      </p>
    </div>
  );
};

const TrendHint = ({ trend }) => {
  if (trend == null || Number.isNaN(trend)) return null;

  const isFlat = trend === 0;
  const isUp = trend > 0;
  const Icon = isFlat ? Minus : isUp ? ArrowUpRight : ArrowDownRight;
  const color = isFlat
    ? "text-slate-400"
    : isUp
      ? "text-emerald-500"
      : "text-amber-500";

  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-medium ${color}`}>
      <Icon className="h-3 w-3" />
      {Math.abs(trend).toFixed(0)}% this week
    </span>
  );
};

const ExternalSegmentLabels = ({ segments, total, activeKey, onHover }) => (
  <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
    {segments.map((segment) => {
      const percent = total ? ((segment.value / total) * 100).toFixed(1) : "0.0";
      const Icon = segment.icon;
      const isActive = segment.key === activeKey;

      return (
        <button
          key={segment.key}
          type="button"
          onMouseEnter={() => onHover(segment.key)}
          className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs transition-all ${
            isActive ? "bg-white/10 ring-1 ring-white/15" : "opacity-80 hover:opacity-100"
          }`}
        >
          <Icon className="h-3.5 w-3.5" style={{ color: segment.color }} strokeWidth={2.25} />
          <span className="text-gray-600 dark:text-slate-300">{segment.shortLabel}</span>
          <span className="font-bold tabular-nums" style={{ color: segment.color }}>
            {percent}%
          </span>
        </button>
      );
    })}
  </div>
);

const RiskMetricRow = ({
  segment,
  value,
  percent,
  trend,
  active,
  animated,
  onHover,
}) => {
  const Icon = segment.icon;
  const sparkPoints = buildSparklinePoints(
    trend ?? (segment.key === "allowed" ? 1 : segment.key === "blocked" ? -1 : 0),
    7,
    segment.sparkSeed,
  );
  const trendUp = trend != null ? trend >= 0 : segment.key === "allowed";

  return (
    <div
      role="presentation"
      onMouseEnter={onHover}
      className={`rounded-xl border px-3 py-2.5 backdrop-blur-md transition-all duration-300 ease-out ${segment.border} ${segment.bg} ${
        active
          ? `-translate-y-0.5 ring-1 ring-white/15 shadow-lg ${segment.glow}`
          : "shadow-sm hover:-translate-y-1 hover:shadow-md"
      }`}
      style={{
        background:
          "linear-gradient(135deg, rgba(255,255,255,0.04) 0%, transparent 60%)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-white/10 ${segment.bg}`}
            style={{ boxShadow: `0 0 14px ${segment.color}44` }}
          >
            <Icon className="h-4 w-4" style={{ color: segment.color }} strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <p
              className={`text-[10px] font-medium uppercase tracking-wider ${DASHBOARD_TEXT_DIM}`}
            >
              {segment.label}
            </p>
            <p className={`mt-0.5 text-2xl font-bold tabular-nums leading-none ${DASHBOARD_TEXT_PRIMARY}`}>
              {value.toLocaleString()}
            </p>
            <p className="mt-1 flex items-center gap-2">
              <span className="text-sm font-bold" style={{ color: segment.color }}>
                {trendUp ? "↑" : "↓"} {percent}%
              </span>
              {trend != null ? (
                <span className={`text-[10px] ${DASHBOARD_TEXT_DIM}`}>
                  vs prior period
                </span>
              ) : null}
            </p>
          </div>
        </div>
        <MiniSparkline points={sparkPoints} color={segment.color} />
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-gray-200/70 dark:bg-slate-800/90">
        <div
          className="h-full rounded-full transition-all duration-1000 ease-out"
          style={{
            width: animated ? `${Math.min(100, Number(percent) || 0)}%` : "0%",
            background: `linear-gradient(90deg, ${segment.gradFrom}, ${segment.gradTo})`,
            boxShadow: `0 0 16px ${segment.color}66`,
          }}
        />
      </div>
    </div>
  );
};

const CommandRiskDistribution = ({ commandCountsByType, trends = {}, weekTrend }) => {
  const { isDark } = useChartTheme();
  const [activeKey, setActiveKey] = useState("allowed");
  const [barsAnimated, setBarsAnimated] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setBarsAnimated(true), 80);
    return () => clearTimeout(timer);
  }, []);

  const values = getSegmentValues(commandCountsByType || {});
  const legendSegments = RISK_SEGMENTS.map((segment) => ({
    ...segment,
    value: values[segment.key] || 0,
  }));
  const chartSegments = legendSegments.filter((segment) => segment.value > 0);
  const total = legendSegments.reduce((sum, segment) => sum + segment.value, 0);

  const stats = useMemo(() => {
    const blockedPct = total ? (values.blocked / total) * 100 : 0;
    const highRiskPct = total ? (values.highRisk / total) * 100 : 0;
    const score = computeSecurityScore(blockedPct, highRiskPct);
    const risk = getRiskLevel(score);

    return {
      blockedPct: blockedPct.toFixed(1),
      score,
      risk,
    };
  }, [total, values.blocked, values.highRisk]);

  const activeIndex = Math.max(
    0,
    chartSegments.findIndex((s) => s.key === activeKey),
  );

  if (!total) {
    return (
      <DashboardCard className="h-full px-5 py-4">
        <h3 className={DASHBOARD_CARD_TITLE}>Command Risk Distribution</h3>
        <p className={`mt-8 text-sm ${DASHBOARD_TEXT_MUTED}`}>No command activity available.</p>
      </DashboardCard>
    );
  }

  const chartData = chartSegments.length
    ? chartSegments
    : [{ ...RISK_SEGMENTS[0], value: 1 }];

  const gradients = RISK_SEGMENTS.map((s) => ({
    id: s.gradId,
    from: s.gradFrom,
    to: s.gradTo,
  }));

  return (
    <DashboardCard className="h-full px-4 py-4 sm:px-5">
      <ChartHeader
        title="Command Risk Distribution"
        extra={
          Number(stats.blockedPct) > 0 ? (
            <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
              {stats.blockedPct}% blocked
            </span>
          ) : null
        }
      />

      <div className="mt-3 grid grid-cols-1 items-stretch gap-3 lg:grid-cols-2 lg:gap-3">
        <div className="flex flex-col items-center justify-center">
          <div className="relative w-full max-w-[260px]">
            <div
              className="pointer-events-none absolute inset-0 m-auto h-40 w-40 rounded-full opacity-50 blur-3xl"
              style={{
                background: `radial-gradient(circle, ${chartData[activeIndex]?.color || DASHBOARD_CHART.allowed}55 0%, transparent 72%)`,
              }}
              aria-hidden
            />
            <div className="relative h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <ChartGradientDefs gradients={gradients} />
                  <Tooltip
                    content={(props) => <RiskPieTooltip {...props} isDark={isDark} />}
                    wrapperStyle={{ zIndex: 20 }}
                  />
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius="42%"
                    outerRadius="94%"
                    paddingAngle={3}
                    cornerRadius={10}
                    stroke="none"
                    isAnimationActive
                    animationBegin={0}
                    animationDuration={1200}
                    animationEasing="ease-out"
                    activeIndex={activeIndex >= 0 ? activeIndex : 0}
                    activeShape={renderActiveShape}
                    onMouseEnter={(_, index) => {
                      if (chartData[index]) setActiveKey(chartData[index].key);
                    }}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={`url(#${entry.gradId})`}
                        style={{
                          filter: `drop-shadow(0 0 10px ${entry.color}66)`,
                          cursor: "pointer",
                        }}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                <CountUpDisplay
                  value={total}
                  className={`text-[1.75rem] font-bold tabular-nums leading-none sm:text-[2rem] ${DASHBOARD_TEXT_PRIMARY}`}
                />
                <span className={`mt-1 text-xs font-medium ${DASHBOARD_TEXT_MUTED}`}>
                  Total Commands
                </span>
                <div className="mt-1">
                  <TrendHint trend={weekTrend} />
                </div>
              </div>
            </div>

            <ExternalSegmentLabels
              segments={legendSegments}
              total={total}
              activeKey={activeKey}
              onHover={setActiveKey}
            />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-2">
       

          {legendSegments.map((segment) => {
            const value = segment.value || 0;
            const percent = total ? ((value / total) * 100).toFixed(1) : "0.0";
            const chartIndex = chartData.findIndex((d) => d.key === segment.key);
            const segmentTrend = trends[segment.key];

            return (
              <RiskMetricRow
                key={segment.key}
                segment={segment}
                value={value}
                percent={percent}
                trend={segmentTrend}
                active={segment.key === activeKey}
                animated={barsAnimated}
                onHover={() => {
                  if (chartIndex >= 0) setActiveKey(segment.key);
                }}
              />
            );
          })}

       
        </div>
      </div>
    </DashboardCard>
  );
};

export default CommandRiskDistribution;
