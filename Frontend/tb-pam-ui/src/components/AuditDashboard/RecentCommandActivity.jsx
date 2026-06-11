import { Command } from "lucide-react";
import DashboardCard from "./DashboardCard";
import {
  DASHBOARD_ACCENT,
  DASHBOARD_BADGE,
  DASHBOARD_BORDER,
  DASHBOARD_CARD_TITLE,
  DASHBOARD_DIVIDER,
  DASHBOARD_ROW_HOVER,
  DASHBOARD_TEXT_MUTED,
  DASHBOARD_TEXT_PRIMARY,
  DASHBOARD_TEXT_SECONDARY,
} from "./dashboardTheme";

const RecentCommandActivity = ({ commands }) => {
  if (!Array.isArray(commands) || commands.length === 0) {
    return (
      <DashboardCard className="px-5 py-4">
        <h3 className={`mb-2 ${DASHBOARD_CARD_TITLE}`}>Recent Command Activity</h3>
        <p className={`text-sm ${DASHBOARD_TEXT_MUTED}`}>
          No recent command activity.
        </p>
      </DashboardCard>
    );
  }

  const formatTimeAgo = (iso) => {
    if (!iso) return "—";
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return "—";

    const diffMs = Date.now() - ts;
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin} min ago`;

    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours} h ago`;

    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} d ago`;
  };

  const getRiskBadge = (type) => {
    const t = (type || "").toLowerCase();

    if (t === "restricted" || t === "blocked" || t === "high_risk") {
      return <span className={DASHBOARD_BADGE.danger}>high</span>;
    }

    if (t === "warning" || t === "suspicious") {
      return <span className={DASHBOARD_BADGE.warning}>medium</span>;
    }

    return <span className={DASHBOARD_BADGE.success}>low</span>;
  };

  return (
    <DashboardCard className="px-5 py-4">
      <div className="mb-3 flex items-center justify-between">
        <span className={DASHBOARD_CARD_TITLE}>Recent Command Activity</span>
        <Command className={`h-4 w-4 ${DASHBOARD_TEXT_MUTED}`} />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className={`border-b text-xs ${DASHBOARD_BORDER} ${DASHBOARD_TEXT_MUTED}`}>
            <tr>
              <th className="py-2 font-medium">User</th>
              <th className="py-2 font-medium">Asset IP</th>
              <th className="py-2 font-medium">Command</th>
              <th className="py-2 font-medium">Risk</th>
              <th className="py-2 font-medium">Time</th>
            </tr>
          </thead>

          <tbody className={`divide-y ${DASHBOARD_DIVIDER}`}>
            {commands.map((cmd) => (
              <tr key={cmd.id} className={DASHBOARD_ROW_HOVER}>
                <td className={`py-2.5 font-medium ${DASHBOARD_TEXT_PRIMARY}`}>
                  {cmd.username}
                </td>

                <td className={`py-2.5 ${DASHBOARD_ACCENT}`}>{cmd.asset_ip}</td>

                <td
                  className={`py-2.5 font-mono text-xs break-all ${DASHBOARD_TEXT_SECONDARY}`}
                >
                  $ {cmd.command}
                </td>

                <td className="py-2.5">{getRiskBadge(cmd.type)}</td>

                <td className={`py-2.5 text-xs ${DASHBOARD_TEXT_MUTED}`}>
                  {formatTimeAgo(cmd.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardCard>
  );
};

export default RecentCommandActivity;
