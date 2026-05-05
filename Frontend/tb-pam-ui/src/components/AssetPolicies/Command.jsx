import { useState, useEffect } from "react";
import { List, Shield, Terminal } from "lucide-react";
import CommandGroup from "./CommandACL/CommandGroup";
import { LinearAccordion } from "@tb/cybersio-platform-shared";
import AclPolicies from "./AclPolicies";
import CommandAuditLogs from "./CommandACL/CommandAuditLogs";
import { getApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const commandItems = [
  {
    id: 1,
    label: "Command Group",
    key: "command-group",
    component: () => <CommandGroup />,
  },
  {
    id: 2,
    label: "ACL Policies",
    key: "acl-policies",
    component: () => <AclPolicies />,
  },
  {
    id: 3,
    label: "Command Audit Logs",
    key: "command-audit-logs",
    component: () => <CommandAuditLogs />,
  },
];

const cardConfig = [
  {
    title: "Command Groups",
    dataKey: "commandgroup",
    icon: List,
    color: "#06b6d4",
  },
  {
    title: "ACL Policies",
    dataKey: "commandacl",
    icon: Shield,
    color: "#3b82f6",
  },
  {
    title: "Command Audit Logs",
    dataKey: "commandlog",
    icon: Terminal,
    color: "#f59e0b",
  },
];

const Command = () => {
  const [dashboardData, setDashboardData] = useState({
    commandgroup: null,
    commandacl: null,
    commandlog: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true);
        const res = await getApiData(PAM_BACKEND_API.COMMAND_DASHBOARD_DATA);
        const data = res?.data?.data ?? res?.data ?? res ?? {};
        setDashboardData({
          commandgroup: data.commandgroup ?? null,
          commandacl: data.commandacl ?? null,
          commandlog: data.commandlog ?? null,
        });
      } catch {
        setDashboardData({
          commandgroup: null,
          commandacl: null,
          commandlog: null,
        });
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  const getCardValue = (dataKey) => {
    const val = dashboardData[dataKey];
    if (loading && val == null) return "-";
    return val != null ? String(val) : "0";
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        {cardConfig.map((card, i) => (
          <div
            key={i}
            className="
              rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700
              bg-slate-100 dark:bg-slate-800
              hover:shadow-md transition
            "
          >
            <div className="flex items-center gap-4">
              <div
                className="p-3 rounded-xl backdrop-blur-sm"
                style={{ backgroundColor: `${card.color}22` }}
              >
                <card.icon size={22} color={card.color} />
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">
                  {getCardValue(card.dataKey)}
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  {card.title}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <LinearAccordion allOptions={commandItems} />
    </>
  );
};

export default Command;