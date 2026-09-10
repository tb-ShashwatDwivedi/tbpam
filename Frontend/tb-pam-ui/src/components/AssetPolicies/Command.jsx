import { useState, useEffect, useRef, useCallback } from "react";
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
    sectionKey: "command-group",
    icon: List,
    color: "#06b6d4",
  },
  {
    title: "ACL Policies",
    dataKey: "commandacl",
    sectionKey: "acl-policies",
    icon: Shield,
    color: "#3b82f6",
  },
  {
    title: "Command Audit Logs",
    dataKey: "commandlog",
    sectionKey: "command-audit-logs",
    icon: Terminal,
    color: "#f59e0b",
  },
];

const Command = () => {
  const accordionRef = useRef(null);
  const [dashboardData, setDashboardData] = useState({
    commandgroup: null,
    commandacl: null,
    commandlog: null,
  });
  const [loading, setLoading] = useState(true);

  const openSection = useCallback((sectionKey) => {
    const item = commandItems.find((entry) => entry.key === sectionKey);
    if (!item || !accordionRef.current) return;

    const buttons = accordionRef.current.querySelectorAll("button");
    const match = Array.from(buttons).find((btn) =>
      btn.textContent?.trim().includes(item.label),
    );
    if (match) {
      match.click();
      match.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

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
            role="button"
            tabIndex={0}
            onClick={() => openSection(card.sectionKey)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openSection(card.sectionKey);
              }
            }}
            className="
              rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700
              bg-slate-100 dark:bg-slate-800
              hover:shadow-md transition cursor-pointer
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

      <div ref={accordionRef}>
        <LinearAccordion allOptions={commandItems} />
      </div>
    </>
  );
};

export default Command;