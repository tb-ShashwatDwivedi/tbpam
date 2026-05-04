import { Command } from "lucide-react";
import { Card } from "@tb/cybersio-platform-shared";

const RecentCommandActivity = ({ commands }) => {
    if (!Array.isArray(commands) || commands.length === 0) {
      return (
        <Card className="border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-sm text-gray-500 dark:text-slate-400">
            No recent command activity.
          </p>
        </Card>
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
  
      if (t === "restricted") {
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-400 uppercase">
            high
          </span>
        );
      }
  
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400 uppercase">
          low
        </span>
      );
    };
  
    return (
      <Card className="border border-gray-400 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">
            Recent Command Activity
          </span>
          <Command className="w-4 h-4 text-gray-400 dark:text-slate-500" />
        </div>
  
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 dark:text-slate-400 border-b border-gray-200 dark:border-slate-700">
              <tr>
                <th className="py-2">User</th>
                <th className="py-2">Asset IP</th>
                <th className="py-2">Command</th>
                <th className="py-2">Risk</th>
                <th className="py-2">Time</th>
              </tr>
            </thead>
  
            <tbody className="divide-y divide-gray-400 dark:divide-slate-700">
              {commands.map((cmd) => (
                <tr
                  key={cmd.id}
                  className="hover:bg-gray-50 dark:hover:bg-slate-800/40 transition"
                >
                  <td className="py-2 font-medium text-gray-800 dark:text-slate-100">
                    {cmd.username}
                  </td>
  
                  <td className="py-2 text-blue-600 dark:text-blue-400">
                    {cmd.asset_ip}
                  </td>
  
                  <td className="py-2 font-mono text-xs text-gray-700 dark:text-slate-200 break-all">
                    $ {cmd.command}
                  </td>
  
                  <td className="py-2">{getRiskBadge(cmd.type)}</td>
  
                  <td className="py-2 text-xs text-gray-500 dark:text-slate-400">
                    {formatTimeAgo(cmd.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    );
  };
  export default RecentCommandActivity;