import React, { useState, useEffect, useMemo } from "react";
import DashboardCard from "./DashboardCard";
import {
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Activity,
  Users,
  Network,
  Terminal,
  Monitor,
  Command,
  Radio,
  TrendingUp,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Search,
} from "lucide-react";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { getApiData } from "../../utils/api_new";
import { useNavigate } from "react-router-dom";
import CommandRiskDistribution from "./CommandRiskDistribution";
import SessionActivityChart from "./SessionActivityChart";
import LoginAttemptsWeeklyChart from "./LoginAttemptsWeeklyChart";
import ConnectionTrendsByProtocolChart from "./ConnectionTrendsByProtocolChart";
import RecentCommandActivity from "./RecentCommandActivity";
import {
  DASHBOARD_ACCENT,
  DASHBOARD_AVATAR_COLORS,
  DASHBOARD_BADGE,
  DASHBOARD_BORDER,
  DASHBOARD_CARD_TITLE,
  DASHBOARD_DIVIDER,
  DASHBOARD_INPUT,
  DASHBOARD_LINK,
  DASHBOARD_METRIC_CARD,
  DASHBOARD_METRIC_CARD_INTERACTIVE,
  DASHBOARD_METRIC_LABEL,
  DASHBOARD_METRIC_SUBLABEL,
  DASHBOARD_PANEL,
  DASHBOARD_ROW_HOVER,
  DASHBOARD_SECTION_TITLE,
  DASHBOARD_TEXT_DIM,
  DASHBOARD_TEXT_MUTED,
  DASHBOARD_TEXT_PRIMARY,
  DASHBOARD_TEXT_SECONDARY,
} from "./dashboardTheme";

const METRIC_ICON_TONES = {
  blue: {
    icon: "bg-blue-500/12 text-blue-500 ring-1 ring-blue-500/25 dark:text-blue-400",
    accent: "from-blue-500/50 via-blue-400/20 to-transparent",
    orb: "bg-blue-500",
  },
  red: {
    icon: "bg-red-500/12 text-red-500 ring-1 ring-red-500/25 dark:text-red-400",
    accent: "from-red-500/50 via-red-400/20 to-transparent",
    orb: "bg-red-500",
  },
  amber: {
    icon: "bg-amber-500/12 text-amber-500 ring-1 ring-amber-500/25 dark:text-amber-400",
    accent: "from-amber-500/50 via-amber-400/20 to-transparent",
    orb: "bg-amber-500",
  },
  green: {
    icon: "bg-emerald-500/12 text-emerald-500 ring-1 ring-emerald-500/25 dark:text-emerald-400",
    accent: "from-emerald-500/50 via-emerald-400/20 to-transparent",
    orb: "bg-emerald-500",
  },
};

const VALUE_TONES = {
  default: "text-gray-900 dark:text-white",
  danger: "text-red-500 dark:text-red-400",
  warning: "text-amber-500 dark:text-amber-400",
  success: "text-emerald-500 dark:text-emerald-400",
};

const TrendBadge = ({ trend }) => {
  if (trend == null || Number.isNaN(trend)) return null;

  const isFlat = trend === 0;
  const isPositive = trend > 0;
  const TrendIcon = isFlat ? Minus : isPositive ? ArrowUpRight : ArrowDownRight;
  const color = isFlat
    ? "text-slate-400"
    : isPositive
      ? "text-emerald-500"
      : "text-red-500";

  return (
    <div className={`flex items-center gap-0.5 text-xs font-medium ${color}`}>
      <TrendIcon className="h-3.5 w-3.5" />
      <span>{Math.abs(trend).toFixed(0)}%</span>
    </div>
  );
};

const MetricCard = ({
  label,
  value,
  sublabel,
  trend,
  valueTone = "default",
  iconTone = "blue",
  Icon,
  onClick,
}) => {
  const tone = METRIC_ICON_TONES[iconTone] || METRIC_ICON_TONES.blue;

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`group relative overflow-hidden ${DASHBOARD_METRIC_CARD} ${
        onClick ? DASHBOARD_METRIC_CARD_INTERACTIVE : ""
      }`}
    >
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${tone.accent}`}
        aria-hidden
      />
      <div
        className={`pointer-events-none absolute -right-5 -top-5 h-16 w-16 rounded-full blur-2xl opacity-[0.14] dark:opacity-[0.07] ${tone.orb}`}
        aria-hidden
      />

      <div className="relative flex items-start gap-3 px-3.5 py-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone.icon}`}
        >
          {Icon && <Icon className="h-4 w-4" strokeWidth={2} />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p
              className={`text-2xl font-bold tabular-nums leading-tight tracking-tight ${
                VALUE_TONES[valueTone] || VALUE_TONES.default
              }`}
            >
              {value}
            </p>
            <TrendBadge trend={trend} />
          </div>
          <p className={`mt-1 ${DASHBOARD_METRIC_LABEL}`}>{label}</p>
          {sublabel && <p className={`mt-0.5 ${DASHBOARD_METRIC_SUBLABEL}`}>{sublabel}</p>}
        </div>
      </div>
    </div>
  );
};

const METRIC_GRID_CLASS = "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";

const MetricSection = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className={DASHBOARD_SECTION_TITLE}>{title}</h2>
    <div className={`grid gap-3 ${METRIC_GRID_CLASS}`}>{children}</div>
  </section>
);

const getBlockedCommandCount = (commandCountsByType = {}) => {
  const blocked =
    commandCountsByType.blocked ?? commandCountsByType.restricted ?? 0;
  return Number(blocked) || 0;
};

const buildDashboardMetrics = (totals = {}) => {
  const successRate =
    totals.successful_logins + totals.failed_logins > 0
      ? (totals.successful_logins /
          (totals.successful_logins + totals.failed_logins)) *
        100
      : 0;

  return {
    totalUsers: totals.total_users ?? 0,
    activeSessions: totals.total_active_connections ?? 0,
    failedLogins: totals.failed_logins ?? 0,
    totalConnections: totals.total_connections ?? 0,
    sshSessions:
      totals.active_ssh_sessions ??
      totals.ssh_login_sessions ??
      totals.ssh_logins ??
      0,
    rdpSessions:
      totals.active_rdp_sessions ??
      totals.rdp_login_sessions ??
      totals.rdp_logins ??
      0,
    blockedCommands: getBlockedCommandCount(totals.command_counts_by_type),
    maliciousIps: totals.malicious_ip_count ?? 0,
    successRate,
    trends: {
      users: totals.total_users_trend ?? totals.users_trend,
      activeSessions: totals.active_sessions_trend,
      failedLogins: totals.failed_logins_trend,
      connections: totals.total_connections_trend,
      ssh: totals.ssh_sessions_trend,
      rdp: totals.rdp_sessions_trend,
      blockedCommands: totals.blocked_commands_trend,
      maliciousIps: totals.malicious_ip_trend,
      successRate: totals.success_rate_trend,
    },
  };
};


const formatLastActive = (ts) => {
  if (!ts) return "—";
  const value = typeof ts === "number" ? ts : Date.parse(ts);
  if (!Number.isFinite(value)) return "—";

  const diffMs = Date.now() - value;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
};

const getUserRiskMeta = (user) => {
  const rawRisk = (
    user?.risk_level ||
    user?.risk ||
    user?.reputation ||
    user?.status ||
    ""
  )
    .toString()
    .toLowerCase();

  if (
    rawRisk.includes("high") ||
    rawRisk.includes("malicious") ||
    rawRisk.includes("critical")
  ) {
    return {
      label: "High Risk",
      className: DASHBOARD_BADGE.danger,
      icon: AlertTriangle,
      iconClass: "text-red-400",
    };
  }

  if (
    rawRisk.includes("suspicious") ||
    rawRisk.includes("blocked") ||
    rawRisk.includes("failed") ||
    rawRisk.includes("warning")
  ) {
    return {
      label: "Suspicious",
      className: DASHBOARD_BADGE.warning,
      icon: AlertTriangle,
      iconClass: "text-amber-400",
    };
  }

  return {
    label: "Normal",
    className: DASHBOARD_BADGE.success,
    icon: CheckCircle2,
    iconClass: "text-emerald-400",
  };
};

const getUserLocationLabel = (user) => {
  return (
    user?.location ||
    user?.country ||
    user?.geo_location ||
    user?.city ||
    (user?.is_local ? "Local" : "")
  );
};

const TopUsersList = ({ users, onViewAll }) => {
  const list = Array.isArray(users) ? users : [];

  return (
    <DashboardCard className="flex h-full flex-col px-5 py-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className={DASHBOARD_CARD_TITLE}>Recent User Logins</h3>
        <button type="button" onClick={onViewAll} className={DASHBOARD_LINK}>
          View all
        </button>
      </div>

      {!list.length ? (
        <p className={`text-sm ${DASHBOARD_TEXT_MUTED}`}>No user logins yet.</p>
      ) : (
        <div className={`divide-y ${DASHBOARD_DIVIDER}`}>
          {list.slice(0, 6).map((user, index) => {
            const name = user.username || "-";
            const email = user.attributes?.["guac-email-address"] || user.email || "-";
            const initial = (name || "?").charAt(0).toUpperCase();
            const ip =
              user.ip_address ||
              user.ip ||
              user.remote_addr ||
              user.private_ip ||
              "—";
            const location = getUserLocationLabel(user) || "—";
            const risk = getUserRiskMeta(user);
            const RiskIcon = risk.icon;

            return (
              <div
                key={`${user.username || name}-${index}`}
                className={`flex items-center gap-3 py-3 first:pt-0 last:pb-0 -mx-2 px-2 rounded-lg ${DASHBOARD_ROW_HOVER}`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white ${DASHBOARD_AVATAR_COLORS[index % DASHBOARD_AVATAR_COLORS.length]}`}
                >
                  {initial}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-sm font-medium truncate ${DASHBOARD_TEXT_PRIMARY}`}>{name}</span>
                    <RiskIcon className={`h-3.5 w-3.5 shrink-0 ${risk.iconClass}`} />
                  </div>
                  <p className={`text-xs truncate ${DASHBOARD_TEXT_MUTED}`}>{email}</p>
                </div>

                {/* <div className="hidden sm:block min-w-[120px] text-right">
                  <p className={`text-xs ${DASHBOARD_ACCENT}`}>{ip}</p>
                  <p className={`text-xs ${DASHBOARD_TEXT_DIM}`}>{location}</p>
                </div> */}

                {/* <span className={`whitespace-nowrap ${risk.className}`}>
                  {risk.label}
                </span> */}

                <span className={`text-xs whitespace-nowrap min-w-[52px] text-right ${DASHBOARD_TEXT_DIM}`}>
                  {formatLastActive(user.lastActive || user.login_time)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </DashboardCard>
  );
};




const TopHistoryConnectionsTable = ({ rows }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const allRows = Array.isArray(rows) ? rows : [];

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return allRows;

    return allRows.filter((row) => {
      const haystack = [
        row?.username,
        row?.connectionName,
        row?.remoteHost,
        row?.identifier,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [allRows, searchQuery]);

  const formatDuration = (startMs, endMs) => {
    if (!startMs || !endMs) return "—";

    const diffMs = endMs - startMs;
    if (diffMs <= 0) return "—";

    const totalSec = Math.floor(diffMs / 1000);

    if (totalSec < 60) return `${totalSec}s`;

    const minutes = Math.floor(totalSec / 60);
    if (minutes < 60) return `${minutes}m`;

    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;

    return `${hours}h ${rem}m`;
  };

  const formatTime = (ms) => {
    if (!ms) return "—";
    return new Date(ms).toLocaleString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  };

  return (
    <DashboardCard className="flex h-full flex-col px-5 py-4">
      <h3 className={`mb-3 ${DASHBOARD_CARD_TITLE}`}>Top History Connections</h3>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search..."
          className={`w-full pl-9 pr-3 ${DASHBOARD_INPUT}`}
        />
      </div>

      {!filteredRows.length ? (
        <p className={`text-sm ${DASHBOARD_TEXT_MUTED}`}>No recent history connections.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className={`border-b text-[11px] uppercase tracking-wide ${DASHBOARD_BORDER} ${DASHBOARD_TEXT_DIM}`}>
                <th className="px-2 py-2 text-left font-medium">User</th>
                <th className="px-2 py-2 text-left font-medium">Event</th>
                <th className="px-2 py-2 text-left font-medium">Remote Host</th>
                <th className="px-2 py-2 text-left font-medium">Duration</th>
                <th className="px-2 py-2 text-left font-medium">Ended</th>
              </tr>
            </thead>

            <tbody className={`divide-y ${DASHBOARD_DIVIDER}`}>
              {filteredRows.slice(0, 6).map((row) => (
                <tr
                  key={row.identifier || `${row.username}-${row.endDate}`}
                  className={DASHBOARD_ROW_HOVER}
                >
                  <td className={`px-2 py-2.5 whitespace-nowrap ${DASHBOARD_TEXT_PRIMARY}`}>
                    {row.username || "Unknown"}
                  </td>
                  <td className={`px-2 py-2.5 whitespace-nowrap ${DASHBOARD_TEXT_SECONDARY}`}>
                    {row.connectionName || "—"}
                  </td>
                  <td className={`px-2 py-2.5 whitespace-nowrap ${DASHBOARD_ACCENT}`}>
                    {row.remoteHost || "—"}
                  </td>
                  <td className={`px-2 py-2.5 whitespace-nowrap ${DASHBOARD_TEXT_SECONDARY}`}>
                    {formatDuration(row.startDate, row.endDate)}
                  </td>
                  <td className={`px-2 py-2.5 whitespace-nowrap ${DASHBOARD_TEXT_MUTED}`}>
                    {formatTime(row.endDate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardCard>
  );
};

const AuditDashboard = () => {
  const [data, setData] = useState(null);
  const [loginAttempts, setLoginAttempts] = useState(null);
  const [connectionTrends, setConnectionTrends] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true);
        setError("");

        const [chartResult, loginResult, trendsResult] = await Promise.allSettled([
          getApiData(PAM_BACKEND_API.CHART_DATA),
          getApiData(PAM_BACKEND_API.LOGIN_ATTEMPTS_WEEKLY),
          getApiData(PAM_BACKEND_API.CONNECTION_TRENDS_BY_PROTOCOL),
        ]);

        if (chartResult.status === "fulfilled") {
          setData(chartResult.value?.data || null);
        } else {
          console.error("Audit dashboard fetch error:", chartResult.reason);
          throw chartResult.reason;
        }

        if (loginResult.status === "fulfilled") {
          setLoginAttempts(loginResult.value?.data || null);
        } else {
          console.error("Login attempts weekly fetch error:", loginResult.reason);
          setLoginAttempts(null);
        }

        if (trendsResult.status === "fulfilled") {
          setConnectionTrends(trendsResult.value?.data || null);
        } else {
          console.error("Connection trends fetch error:", trendsResult.reason);
          setConnectionTrends(null);
        }
      } catch (err) {
        console.error("Audit dashboard fetch error:", err);
        const msg =
          err?.response?.data?.message ||
          "Failed to load audit dashboard data. Please try again.";
        setError(msg);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboard();
  }, []);

  const totals = data?.totals || {};
  const metrics = buildDashboardMetrics(totals);

  return (
    <div className={`mt-2 space-y-8 ${DASHBOARD_PANEL}`}>
      {/* <Card className="bg-slate-900/60 border border-slate-700/60 px-4 py-3">
        <Status />
      </Card> */}

      {loading && (
        <div className={`text-sm ${DASHBOARD_TEXT_MUTED}`}>Loading dashboard…</div>
      )}
      {error && !loading && (
        <div className="text-sm text-red-500">{error}</div>
      )}

      {!loading && !error && data && (
        <>
          <div className="space-y-5">
            <MetricSection title="Identity Metrics">
              <MetricCard
                label="Total Users"
                value={metrics.totalUsers}
                sublabel="Users onboarded"
                trend={metrics.trends.users}
                Icon={Users}
                onClick={() => navigate("/pam/users")}
              />
              <MetricCard
                label="Active Sessions"
                value={metrics.activeSessions}
                sublabel="All current sessions"
                trend={metrics.trends.activeSessions}
                Icon={Activity}
                onClick={() => navigate("/pam/audit/active-connection")}
              />
              <MetricCard
                label="Failed Logins"
                value={metrics.failedLogins}
                sublabel="Last 24h login attempts"
                trend={metrics.trends.failedLogins}
                valueTone="danger"
                iconTone="red"
                Icon={ShieldAlert}
                onClick={() => navigate("/pam/audit/logs?status=failed")}
              />
            </MetricSection>

            <MetricSection title="Access Metrics">
              <MetricCard
                label="Total Connections"
                value={metrics.totalConnections}
                sublabel="All connection objects"
                trend={metrics.trends.connections}
                Icon={Network}
                onClick={() => navigate("/pam/workbench/assets")}
              />
              <MetricCard
                label="Active SSH Sessions"
                value={metrics.sshSessions}
                sublabel="Last 24h login sessions"
                trend={metrics.trends.ssh}
                Icon={Terminal}
                onClick={() => navigate("/pam/audit/active-connection")}
              />
              <MetricCard
                label="Active RDP Sessions"
                value={metrics.rdpSessions}
                sublabel="Remote desktop sessions"
                trend={metrics.trends.rdp}
                Icon={Monitor}
                onClick={() => navigate("/pam/audit/active-connection")}
              />
            </MetricSection>

            <MetricSection title="Security Metrics">
              <MetricCard
                label="Blocked Commands"
                value={metrics.blockedCommands}
                sublabel="Commands intercepted"
                trend={metrics.trends.blockedCommands}
                valueTone="warning"
                iconTone="amber"
                Icon={Command}
                onClick={() => navigate("/pam/command-monitoring")}
              />
              <MetricCard
                label="Malicious IPs"
                value={metrics.maliciousIps}
                sublabel="Threat intelligence hits"
                trend={metrics.trends.maliciousIps}
                valueTone="warning"
                iconTone="amber"
                Icon={Radio}
                onClick={() => navigate("/pam/ip-reputation")}
              />
              <MetricCard
                label="Success Rate"
                value={`${metrics.successRate.toFixed(1)}%`}
                sublabel="Login success"
                trend={metrics.trends.successRate}
                valueTone="success"
                iconTone="green"
                Icon={TrendingUp}
              />
            </MetricSection>
          </div>

          <section className="space-y-3">
            <h2 className={DASHBOARD_SECTION_TITLE}>Activity Overview</h2>
            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1 items-stretch w-full">
              <div className="min-w-0">
                <CommandRiskDistribution
                  commandCountsByType={totals.command_counts_by_type}
                />
              </div>
              <div className="min-w-0">
                <SessionActivityChart
                  buckets={data.session_activity_24h}
                  yesterdayBuckets={data.session_activity_24h_yesterday}
                />
              </div>
              <div className="min-w-0">
                <LoginAttemptsWeeklyChart
                  series={loginAttempts?.series}
                  period={loginAttempts?.period}
                />
              </div>
              <div className="min-w-0">
                <ConnectionTrendsByProtocolChart
                  series={connectionTrends?.series}
                  period={connectionTrends?.period}
                />
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className={DASHBOARD_SECTION_TITLE}>Recent Activity</h2>
            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1 items-stretch w-full">
              <div className="min-w-0">
                <TopUsersList
                  users={data.recent_user_logins || data.top_users}
                  onViewAll={() => navigate("/pam/audit/logs")}
                />
              </div>
              <div className="min-w-0">
                <TopHistoryConnectionsTable rows={data.top_history_connections} />
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className={DASHBOARD_SECTION_TITLE}>Command Activity</h2>
            <RecentCommandActivity commands={data.top_commands} />
          </section>
        </>
      )}
    </div>
  );
};

export default AuditDashboard;