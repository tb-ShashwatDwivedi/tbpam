export const DASHBOARD_PANEL =
  "relative overflow-hidden rounded-xl bg-gray-50 p-4 dark:bg-[#0b0e14] " +
  "before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(ellipse_at_20%_0%,rgba(59,130,246,0.06),transparent_50%)] " +
  "before:content-[''] dark:before:bg-[radial-gradient(ellipse_at_20%_0%,rgba(59,130,246,0.08),transparent_55%)]";

/** Chart / list panels — glass depth */
export const DASHBOARD_CARD =
  "rounded-xl border border-gray-200/80 bg-white/95 shadow-sm shadow-gray-200/30 " +
  "backdrop-blur-sm transition-all duration-250 ease-out " +
  "hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/10 " +
  "dark:border-[rgba(84,125,255,0.18)] dark:bg-[linear-gradient(180deg,rgba(19,28,52,0.95),rgba(12,18,35,0.95))] " +
  "dark:shadow-[0_10px_30px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.04)] " +
  "dark:hover:shadow-[0_14px_36px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]";

export const DASHBOARD_ACTIVITY_SECTION_TITLE =
  "text-base font-semibold tracking-tight text-gray-800 dark:text-slate-100 sm:text-[20px] sm:font-semibold";

/** KPI metric tiles — light: clean white card; dark: navy glass */
export const DASHBOARD_METRIC_CARD =
  "rounded-xl border border-gray-200 bg-gradient-to-br from-white via-white to-slate-50 " +
  "shadow-[0_4px_14px_rgba(15,23,42,0.06)] " +
  "dark:border-slate-700/60 dark:from-[#1c2439] dark:via-[#172035] dark:to-[#141b2d] " +
  "dark:shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.05)]";

export const DASHBOARD_METRIC_CARD_INTERACTIVE =
  "cursor-pointer transition-all duration-200 " +
  "hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-[0_8px_20px_rgba(15,23,42,0.1)] " +
  "dark:hover:border-slate-500/70 dark:hover:shadow-[0_12px_28px_rgba(0,0,0,0.35)] " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500/50";

export const DASHBOARD_METRIC_LABEL =
  "text-xs font-semibold text-gray-700 dark:text-slate-100";

export const DASHBOARD_METRIC_SUBLABEL =
  "text-[11px] leading-snug text-gray-500 dark:text-slate-400";

export const DASHBOARD_SECTION_TITLE =
  "text-[11px] font-semibold uppercase tracking-widest text-gray-500 dark:text-slate-500";

export const DASHBOARD_CHART_TITLE =
  "text-sm font-semibold text-gray-900 dark:text-white sm:text-[15px]";

export const DASHBOARD_CARD_TITLE =
  "text-sm font-semibold text-gray-900 dark:text-white";

export const DASHBOARD_INPUT =
  "rounded-lg border border-gray-300 bg-gray-50 py-2 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-slate-700/80 dark:bg-[#0d1321] dark:text-slate-200 dark:placeholder:text-slate-500";

export const DASHBOARD_DIVIDER = "divide-gray-200 dark:divide-slate-700/60";

export const DASHBOARD_BORDER = "border-gray-200 dark:border-slate-700/60";

export const DASHBOARD_TEXT_PRIMARY = "text-gray-900 dark:text-white";

export const DASHBOARD_TEXT_SECONDARY = "text-gray-600 dark:text-slate-300";

export const DASHBOARD_TEXT_MUTED = "text-gray-500 dark:text-slate-400";

export const DASHBOARD_TEXT_DIM = "text-gray-500 dark:text-[#b4b7bd]";

export const DASHBOARD_ACCENT = "text-blue-600 dark:text-blue-400";

export const DASHBOARD_LINK =
  "text-xs font-medium text-blue-600 hover:text-blue-500 transition-colors dark:text-blue-400 dark:hover:text-blue-300";

export const DASHBOARD_ROW_HOVER =
  "transition hover:bg-gray-50 dark:hover:bg-[#0d1321]";

export const DASHBOARD_BADGE = {
  success:
    "rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-[#28c76f]",
  warning:
    "rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-[#ff9f43]",
  danger:
    "rounded-full border border-red-500/30 bg-red-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-red-600 dark:text-[#ea5455]",
};

export const DASHBOARD_TAG = {
  neutral:
    "rounded-md border border-gray-300 bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:border-slate-700/80 dark:bg-[#0d1321] dark:text-slate-300",
  peak:
    "rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-[#ff9f43]",
};

export const DASHBOARD_AVATAR_COLORS = [
  "bg-blue-500",
  "bg-indigo-500",
  "bg-violet-500",
  "bg-cyan-500",
  "bg-sky-500",
  "bg-teal-500",
];

/** Chart palette aligned with dashboard accents */
export const DASHBOARD_CHART = {
  allowed: "#28c76f",
  blocked: "#ff9f43",
  highRisk: "#ea5455",
  today: "#3b82f6",
  yesterday: "#475569",
  peak: "#ff9f43",
  grid: "#1e293b",
  gridLight: "#e2e8f0",
  axis: "#94a3b8",
  axisLight: "#64748b",
  tooltipBg: "#161d31",
  tooltipBorder: "#334155",
  tooltipLabel: "#ffffff",
  loginSuccess: "#10b981",
  loginFailed: "#f43f5e",
  protocolTotal: "#22d3ee",
  protocolSsh: "#3b82f6",
  protocolRdp: "#a855f7",
};

export const isDashboardDarkMode = () =>
  typeof document !== "undefined" &&
  document.documentElement.classList.contains("dark");

export const getDashboardTooltipStyle = (isDark) => ({
  backgroundColor: isDark ? DASHBOARD_CHART.tooltipBg : "#ffffff",
  border: `1px solid ${isDark ? DASHBOARD_CHART.tooltipBorder : "#cbd5e1"}`,
  borderRadius: "0.5rem",
  fontSize: "12px",
  color: isDark ? DASHBOARD_CHART.tooltipLabel : "#0f172a",
});
