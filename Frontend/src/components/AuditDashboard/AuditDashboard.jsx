import React, { useState, useEffect } from "react";
import { Card } from "@tb/cybersio-platform-shared";
import {
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Users,
  HardDrive,
  Logs,
  CheckCircle,
  XCircle,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { getApiData } from "../../utils/api_new";
import { useNavigate } from "react-router-dom";
import CommandRiskDistribution from "./CommandRiskDistribution";
import SessionActivityChart from "./SessionActivityChart";
import RecentCommandActivity from "./RecentCommandActivity";

const StatCard = ({
  label,
  value,
  sublabel,
  trend,
  tone = "default",
  Icon,
  onClick,
}) => {
  const trendPositive = trend != null && trend >= 0;
  const TrendIcon = trendPositive ? ArrowUpRight : ArrowDownRight;
  const trendColor = trendPositive ? "text-emerald-500" : "text-red-500";

  // 🔹 Border tone
  const borderTone =
    tone === "danger"
      ? "border-red-500/40 hover:border-red-500"
      : tone === "success"
        ? "border-emerald-500/40 hover:border-emerald-500"
        : "border-gray-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500";

  // 🔹 Tone-based styles
  const toneStyles = {
    default: {
      label:
        "text-indigo-500 dark:text-indigo-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300",
      value:
        "text-indigo-700 dark:text-indigo-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400",
      icon:
        "text-indigo-400 dark:text-indigo-500 group-hover:text-indigo-500",
    },
    success: {
      label:
        "text-emerald-600 dark:text-emerald-400 group-hover:text-emerald-400",
      value:
        "text-emerald-700 dark:text-emerald-300 group-hover:text-emerald-400",
      icon:
        "text-emerald-500 group-hover:text-emerald-400",
    },
    danger: {
      label:
        "text-red-600 dark:text-red-400 group-hover:text-red-700",
      value:
        "text-red-700 dark:text-red-300 group-hover:text-red-800",
      icon:
        "text-red-500 group-hover:text-red-600",
    },
  };

  const currentTone = toneStyles[tone] || toneStyles.default;

  return (
    <Card
      onClick={onClick}
      className={`
        group flex flex-col gap-1 px-4 py-3 
        bg-white dark:bg-slate-900/60 
        border ${borderTone}
        rounded-2xl
        transition-all duration-300 ease-out
        ${onClick
          ? `
          cursor-pointer
          hover:-translate-y-1
          hover:scale-[1.02]
          hover:shadow-xl
          active:scale-[0.98]
        `
          : ""
        }
      `}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-medium uppercase tracking-wide transition ${currentTone.label}`}
        >
          {label}
        </span>

        {Icon && (
          <Icon
            className={`w-5 h-5 transition ${currentTone.icon}`}
          />
        )}
      </div>

      {/* Value */}
      <span
        className={`text-2xl font-semibold transition ${currentTone.value}`}
      >
        {value}
      </span>

      {/* Sublabel */}
      {sublabel && (
        <span className="text-xs text-gray-500 dark:text-slate-400">
          {sublabel}
        </span>
      )}

      {/* Trend */}
      {trend != null && (
        <div className="flex items-center gap-1 text-xs mt-1">
          <TrendIcon className={`w-3 h-3 ${trendColor}`} />
          <span className={trendColor}>
            {Math.abs(trend).toFixed(1)}%
          </span>
          <span className="text-gray-500 dark:text-slate-500 ml-1">
            vs last period
          </span>
        </div>
      )}
    </Card>
  );
};


const TopUsersList = ({ users }) => {
  if (!Array.isArray(users) || users.length === 0) {
    return (
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 px-4 py-3">
        <p className="text-sm text-gray-500 dark:text-slate-400">
          No user activity yet.
        </p>
      </Card>
    );
  }

  const formatLastActive = (ts) => {
    if (!ts) return "—";
    const diffMs = Date.now() - ts;
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin} min ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours} h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} d ago`;
  };

  return (
    <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 px-4 py-3 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-900 dark:text-slate-100">
          New User Logins
        </span>
        <Users className="w-4 h-4 text-gray-400 dark:text-slate-500" />
      </div>

      <div className="space-y-2">
        {users.map((u) => {
          const name = u.attributes?.["guac-full-name"] || u.username;
          const email = u.attributes?.["guac-email-address"];
          const initial = (name || u.username || "?").charAt(0).toUpperCase();

          return (
            <div
              key={u.username}
              className="flex items-center justify-between gap-3 rounded-lg bg-gray-100 dark:bg-slate-800/60 px-3 py-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 dark:bg-slate-700 text-sm font-semibold text-gray-900 dark:text-slate-100">
                  {initial}
                </div>

                <div className="min-w-0">
                  <span className="text-sm font-medium text-gray-900 dark:text-slate-100 truncate">
                    {name || "Unknown"}
                  </span>
                  <p className="text-xs text-gray-500 dark:text-slate-400 truncate">
                    {email || u.username}
                  </p>
                </div>
              </div>

              <span className="text-xs text-gray-500 dark:text-slate-400 whitespace-nowrap">
                {formatLastActive(u.lastActive)}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
};




const TopHistoryConnectionsTable = ({ rows }) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    return (
      <Card className="border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px- py-3">
        <p className="text-sm text-gray-500 dark:text-slate-400">
          No recent history connections.
        </p>
      </Card>
    );
  }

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
    return new Date(ms).toLocaleString();
  };

  return (
    <Card className="border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">
          Top History Connections
        </span>

        <HardDrive className="w-4 h-4 text-gray-400 dark:text-slate-500" />
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-400 dark:border-slate-800 text-gray-500 dark:text-slate-400 text-xs">
              <th className="px-3 py-2 text-left font-medium">User</th>
              <th className="px-3 py-2 text-left font-medium">Asset</th>
              <th className="px-3 py-2 text-left font-medium">Remote Host</th>
              <th className="px-3 py-2 text-left font-medium">Duration</th>
              <th className="px-3 py-2 text-left font-medium">Ended</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-400 dark:divide-slate-700">
            {rows.slice(0, 5).map((r) => (
              <tr
                key={r.identifier}
                className="hover:bg-gray-50 dark:hover:bg-slate-800/40 transition"
              >
                <td className="px-3 py-2 text-gray-800 dark:text-slate-100 whitespace-nowrap">
                  {r.username || "Unknown"}
                </td>

                <td className="px-3 py-2 text-gray-800 dark:text-slate-100 whitespace-nowrap">
                  {r.connectionName}
                </td>

                <td className="px-3 py-2 text-gray-500 dark:text-slate-400 whitespace-nowrap">
                  {r.remoteHost}
                </td>

                <td className="px-3 py-2 text-gray-800 dark:text-slate-100 whitespace-nowrap">
                  {formatDuration(r.startDate, r.endDate)}
                </td>

                <td className="px-3 py-2 text-gray-500 dark:text-slate-400 whitespace-nowrap">
                  {formatTime(r.endDate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

const AuditDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true);
        setError("");
        const res = await getApiData(PAM_BACKEND_API.CHART_DATA);
        setData(res?.data || null);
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

  const successRate =
    totals.successful_logins
      ? (totals.successful_logins / (totals.successful_logins + totals.failed_logins)) * 100
      : 0;

  return (
    <div className="space-y-4 mt-2">
      {/* <Card className="bg-slate-900/60 border border-slate-700/60 px-4 py-3">
        <Status />
      </Card> */}

      {loading && (
        <div className="text-sm text-slate-400">Loading dashboard…</div>
      )}
      {error && !loading && (
        <div className="text-sm text-red-500">{error}</div>
      )}

      {!loading && !error && data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-8 gap-3 ml-2">
            <StatCard
              label="Active Sessions"
              value={totals.total_active_connections ?? 0}
              sublabel={`${totals.total_connections ?? 0} total connections`}
              tone="success"
              Icon={Activity}
              onClick={() => navigate("/pam/audit/active-connection")}
            />

            <StatCard
              label="Total Connections"
              value={totals.total_connections ?? 0}
              sublabel="All connection objects"
              Icon={HardDrive}
              onClick={() => navigate("/pam/workbench/assets")}
            />

            <StatCard
              label="Total Users"
              value={totals.total_users ?? 0}
              sublabel="Users onboarded"
              Icon={Users}
              onClick={() => navigate("/pam/users")}
            />

            <StatCard
              label="Login Logs"
              value={(totals.successful_logins + totals.failed_logins) ?? 0}
              sublabel="Last 24h login attempts"
              Icon={Logs}
              onClick={() => navigate("/pam/audit/logs")}
            />

            <StatCard
              label="Successful Logins"
              value={totals.successful_logins ?? 0}
              sublabel="Last 24h login success"
              tone="success"
              Icon={CheckCircle}
              onClick={() => navigate("/pam/audit/logs?status=success")}
            />

            <StatCard
              label="Failed Logins"
              value={totals.failed_logins ?? 0}
              sublabel="Last 24h failed logins"
              tone="danger"
              Icon={XCircle}
              onClick={() => navigate("/pam/audit/logs?status=failed")}
            />

            <StatCard
              label="Malicious IPs"
              value={totals.malicious_ip_count ?? 0}
              tone={totals.malicious_ip_count ? "danger" : "success"}
              Icon={ShieldAlert}
              onClick={() => navigate("/pam/ip-reputation")}
            />
            <StatCard label="Success Rate"
             value={`${successRate.toFixed(1)}%`}
              sublabel="Login success"
               tone="success"
               Icon={CheckCircle2} />
          </div>

          {/* Middle row: command risk + top users */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="lg:col-span-2">
              <CommandRiskDistribution
                commandCountsByType={totals.command_counts_by_type}
              />
            </div>
            <TopUsersList users={data.top_users} />
          </div>

          {/* Session activity + history connections */}
          <div className="grid grid-cols-1  gap-3">
            <div className="lg:col-span-2">
              <SessionActivityChart buckets={data.session_activity_24h} />
            </div>
            <div className="lg:col-span-2">
              <TopHistoryConnectionsTable rows={data.top_history_connections} />
            </div>
          </div>

          {/* Bottom row: recent commands */}
          <div className="grid grid-cols-1 gap-3">
            <RecentCommandActivity commands={data.top_commands} />
          </div>
        </>
      )}
    </div>
  );
};

export default AuditDashboard;