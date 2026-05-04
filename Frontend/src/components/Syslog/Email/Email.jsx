import { useState } from "react";
import { Plus } from "lucide-react";
import { Table } from "@tb/cybersio-platform-shared";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import AddSmtpServerModal from "./AddSmtpServerModal";
import AddNotificationRuleModal from "./AddNotificationRuleModal";
import ViewNotificationRuleModal from "./ViewNotificationRuleModal";
import { NotificationRulesHeaderCells } from "./NotificationRulesHeaderCells";

const Email = () => {
  const [smtpModalOpen, setSmtpModalOpen] = useState(false);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [viewRuleModalOpen, setViewRuleModalOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState(null);
  const [rulesReload, setRulesReload] = useState(0);

  const handleViewRule = (rule) => {
    setSelectedRule(rule);
    setViewRuleModalOpen(true);
  };

  return (
    <div className="space-y-8">
      {/* Email Configurations */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
            Email Configurations
          </h2>
          <div>
            <button
              type="button"
              className="mr-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 transition-all shadow-sm"
              onClick={() => setSmtpModalOpen(true)}
            >
              <Plus className="w-4 h-4" />
              Add SMTP Server
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 transition-all shadow-sm"
              onClick={() => setRuleModalOpen(true)}
            >
              <Plus className="w-4 h-4" />
              Add Rule
            </button>
          </div>
        </div>
      </section>

      {/* Notification Rules */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
            Notification Rules
          </h2>
        </div>
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 shadow-sm overflow-hidden">
          <Table
            apiEndpoint={PAM_BACKEND_API.NOTIFICATION_RULES}
            columns={NotificationRulesHeaderCells(handleViewRule)}
            showColumnSelector={false}
            max={10}
            pagination
            refreshTrigger={rulesReload}
            emptyMessage="No notification rules found"
          />
        </div>
      </section>

      <AddSmtpServerModal
        isOpen={smtpModalOpen}
        onClose={() => setSmtpModalOpen(false)}
        onSuccess={() => setSmtpModalOpen(false)}
      />

      <AddNotificationRuleModal
        isOpen={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        onSuccess={() => {
          setRulesReload((prev) => prev + 1);
          setRuleModalOpen(false);
        }}
      />

      <ViewNotificationRuleModal
        isOpen={viewRuleModalOpen}
        onClose={() => {
          setViewRuleModalOpen(false);
          setSelectedRule(null);
        }}
        rule={selectedRule}
      />
    </div>
  );
};

export default Email;
