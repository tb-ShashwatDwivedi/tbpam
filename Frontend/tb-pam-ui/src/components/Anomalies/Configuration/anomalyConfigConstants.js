export const SEVERITY_OPTIONS = [
  { value: "low", label: "low" },
  { value: "medium", label: "medium" },
  { value: "high", label: "high" },
  { value: "critical", label: "critical" },
];

export const AUTO_ACTION_OPTIONS = [
  { value: "alert_only", label: "Alert only" },
  { value: "require_mfa", label: "Require MFA" },
  { value: "block_connection", label: "Block connection" },
  { value: "terminate_session", label: "Terminate session" },
  { value: "suspend_account", label: "Suspend account" },
];

export const ANOMALY_TYPE_META = {
  frequent_session_reconnects: {
    title: "Frequent Session Reconnects",
    icon: "zap",
  },
  multiple_concurrent_sessions: {
    title: "Multiple Privileged Sessions Opened Simultaneously",
    icon: "monitor",
  },
  session_duration_exceeded: {
    title: "Session Duration Exceeds Normal Baseline",
    icon: "clock",
  },
  unauthorized_server_access: {
    title: "Access to Unauthorized Servers",
    icon: "shield-alert",
  },
  unusual_session_volume: {
    title: "Unusual Increase in Privileged Sessions",
    icon: "trending-up",
  },
};

export const getAnomalyTitle = (type, label) =>
  ANOMALY_TYPE_META[type]?.title || label || type;

export const formatActionLabel = (action) => {
  const match = AUTO_ACTION_OPTIONS.find((item) => item.value === action);
  return match?.label || action?.replace(/_/g, " ") || "—";
};

export const formatSeverityLabel = (severity) =>
  severity ? String(severity).charAt(0).toUpperCase() + String(severity).slice(1) : "—";

export const severityBadgeClass = (severity = "") => {
  switch (severity) {
    case "low":
      return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30";
    case "medium":
      return "bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30";
    case "high":
      return "bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30";
    case "critical":
      return "bg-red-100 text-red-700 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30";
    default:
      return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30";
  }
};
