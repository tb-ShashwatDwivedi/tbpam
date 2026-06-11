import {
  DASHBOARD_CHART,
  DASHBOARD_TAG,
  DASHBOARD_TEXT_DIM,
  DASHBOARD_TEXT_MUTED,
  DASHBOARD_TEXT_PRIMARY,
  DASHBOARD_TEXT_SECONDARY,
  getDashboardTooltipStyle,
  isDashboardDarkMode,
} from "./dashboardTheme";
import { formatCount, useCountUp } from "./dashboardChartUtils";

export const formatPeriodBadge = (period) => {
  if (period === "7d") return "Weekly";
  if (period === "today") return "Today";
  if (!period) return "";
  return period.charAt(0).toUpperCase() + period.slice(1);
};

export const useChartTheme = () => {
  const isDark = isDashboardDarkMode();
  return {
    isDark,
    axisFill: isDark ? DASHBOARD_CHART.axis : DASHBOARD_CHART.axisLight,
    gridStroke: isDark ? DASHBOARD_CHART.grid : DASHBOARD_CHART.gridLight,
    tooltipStyle: getDashboardTooltipStyle(isDark),
    labelColor: isDark ? DASHBOARD_CHART.tooltipLabel : "#0f172a",
  };
};

export const ChartGradientDefs = ({ gradients = [] }) => (
  <defs>
    {gradients.map(({ id, from, to, fromOpacity = 0.95, toOpacity = 0.35 }) => (
      <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={from} stopOpacity={fromOpacity} />
        <stop offset="100%" stopColor={to || from} stopOpacity={toOpacity} />
      </linearGradient>
    ))}
    {gradients.map(({ id, from, to }) => (
      <linearGradient key={`${id}-radial`} id={`${id}-radial`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor={from} stopOpacity={0.35} />
        <stop offset="100%" stopColor={to || from} stopOpacity={0.05} />
      </linearGradient>
    ))}
  </defs>
);

export const ChartHeader = ({ title, badge, extra }) => (
  <div className="flex items-start justify-between gap-3">
    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{title}</h3>
    <div className="flex shrink-0 items-center gap-2">
      {extra}
      {badge ? <span className={DASHBOARD_TAG.neutral}>{badge}</span> : null}
    </div>
  </div>
);

export const ChartLegendDot = ({ color, label, className = "" }) => (
  <div className={`flex items-center gap-2 text-xs ${DASHBOARD_TEXT_SECONDARY} ${className}`}>
    <span
      className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/10"
      style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}55` }}
    />
    {label}
  </div>
);

export const ChartSummaryPill = ({ label, value, tone = "default" }) => {
  const toneClass =
    tone === "success"
      ? "text-emerald-500 dark:text-emerald-400"
      : tone === "danger"
        ? "text-rose-500 dark:text-rose-400"
        : tone === "warning"
          ? "text-amber-500 dark:text-amber-400"
          : DASHBOARD_TEXT_PRIMARY;

  return (
    <div className="rounded-lg border border-gray-200/80 bg-gray-50/80 px-3 py-2 dark:border-slate-700/50 dark:bg-[#0d1321]/80">
      <p className={`text-[10px] font-medium uppercase tracking-wide ${DASHBOARD_TEXT_DIM}`}>
        {label}
      </p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums leading-none ${toneClass}`}>
        {value}
      </p>
    </div>
  );
};

export const ChartPlotSurface = ({ children, className = "" }) => (
  <div
    className={`relative overflow-hidden rounded-xl border border-gray-200/60 bg-gradient-to-b from-gray-50/50 to-transparent px-1 py-2 dark:border-slate-700/40 dark:from-[#0d1321]/60 dark:to-transparent ${className}`}
  >
    {children}
  </div>
);

export const SegmentProgressRow = ({ color, label, value, percent, active }) => (
  <div
    className={`rounded-lg px-2 py-2 transition-colors ${
      active ? "bg-gray-100 dark:bg-slate-800/60" : ""
    }`}
  >
    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}66` }}
        />
        <span className={`truncate ${DASHBOARD_TEXT_SECONDARY}`}>{label}</span>
      </div>
      <span className={`shrink-0 tabular-nums ${DASHBOARD_TEXT_MUTED}`}>
        {value}{" "}
        <span className={DASHBOARD_TEXT_DIM}>({percent}%)</span>
      </span>
    </div>
    <div className="h-1.5 overflow-hidden rounded-full bg-gray-200/80 dark:bg-slate-700/80">
      <div
        className="h-full rounded-full transition-all duration-500 ease-out"
        style={{
          width: `${Math.min(100, Math.max(0, Number(percent) || 0))}%`,
          backgroundColor: color,
          boxShadow: `0 0 10px ${color}44`,
        }}
      />
    </div>
  </div>
);

export const MiniSparkline = ({ points = [], color = "#3b82f6", width = 56, height = 22 }) => {
  if (!points.length) return null;

  const max = Math.max(...points, 0.01);
  const coords = points.map((p, i) => {
    const x = points.length <= 1 ? width / 2 : (i / (points.length - 1)) * width;
    const y = height - (p / max) * (height - 4) - 2;
    return [x, y];
  });

  const linePath = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;

  return (
    <svg width={width} height={height} className="shrink-0 opacity-90" aria-hidden>
      <path d={areaPath} fill={color} fillOpacity={0.12} />
      <path d={linePath} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const CountUpDisplay = ({ value, className = "", duration = 900 }) => {
  const display = useCountUp(value, { duration });
  return <span className={className}>{formatCount(display)}</span>;
};

export const DashboardChartTooltip = ({ active, payload, label, isDark, footer }) => {
  if (!active || !payload?.length) return null;

  return (
    <div
      className="rounded-lg border px-3 py-2 shadow-lg"
      style={getDashboardTooltipStyle(isDark)}
    >
      {label ? (
        <p
          className="mb-1.5 text-xs font-semibold"
          style={{ color: isDark ? DASHBOARD_CHART.tooltipLabel : "#0f172a" }}
        >
          {label}
        </p>
      ) : null}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-gray-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || entry.fill }}
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-gray-900 dark:text-white">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
      {footer ? <div className="mt-1.5 border-t border-slate-600/40 pt-1.5">{footer}</div> : null}
    </div>
  );
};
