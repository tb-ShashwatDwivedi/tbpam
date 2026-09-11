import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Loader, Table } from "@tb/cybersio-platform-shared";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import { getApiData } from "../../../utils/api_new";
import AddSmtpServerModal from "./AddSmtpServerModal";
import AddNotificationRuleModal from "./AddNotificationRuleModal";
import ViewNotificationRuleModal from "./ViewNotificationRuleModal";
import { NotificationRulesHeaderCells } from "./NotificationRulesHeaderCells";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

const formatProvider = (value) => {
  if (!value) return "—";
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const SmtpConfigCard = ({ config }) => {
  const fields = [
    { label: "Provider", value: formatProvider(config.smtp_provider) },
    { label: "Host", value: config.host },
    { label: "Port", value: config.port },
    { label: "TLS Mode", value: config.tls_mode || (config.secure ? "ssl" : "starttls") },
    { label: "Username", value: config.username },
    { label: "From Address", value: config.from_address },
    { label: "From Name", value: config.from_name },
    { label: "Last Updated", value: formatDate(config.updated_at) },
  ];

  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700">
        <h3 className="text-base font-semibold text-gray-800 dark:text-white">SMTP Server</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
          Active email configuration from the notification engine
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
        {fields.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {label}
            </dt>
            <dd className="mt-1 text-sm text-gray-800 dark:text-gray-100 break-all">
              {value || "—"}
            </dd>
          </div>
        ))}
      </div>
    </div>
  );
};

const Email = () => {
  const [smtpModalOpen, setSmtpModalOpen] = useState(false);
  const [smtpConfig, setSmtpConfig] = useState(null);
  const [smtpLoading, setSmtpLoading] = useState(true);
  const [smtpError, setSmtpError] = useState("");
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [viewRuleModalOpen, setViewRuleModalOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState(null);
  const [rulesReload, setRulesReload] = useState(0);

  const fetchSmtpConfig = useCallback(async () => {
    try {
      setSmtpLoading(true);
      setSmtpError("");
      const response = await getApiData(PAM_BACKEND_API.EMAIL_SETUP);
      setSmtpConfig(response?.data || null);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404) {
        setSmtpConfig(null);
        return;
      }
      setSmtpConfig(null);
      setSmtpError(
        err?.response?.data?.message || "Failed to load SMTP configuration. Please try again later.",
      );
    } finally {
      setSmtpLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSmtpConfig();
  }, [fetchSmtpConfig]);

  const openAddSmtpModal = () => {
    setSmtpModalOpen(true);
  };

  const handleViewRule = (rule) => {
    setSelectedRule(rule);
    setViewRuleModalOpen(true);
  };

  return (
    <div className="space-y-8">
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
            Email Configurations
          </h2>
          <div>
            {!smtpConfig && !smtpLoading && (
              <button
                type="button"
                className="mr-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 transition-all shadow-sm"
                onClick={openAddSmtpModal}
              >
                <Plus className="w-4 h-4" />
                Add SMTP Server
              </button>
            )}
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

        {smtpLoading ? (
          <div className="flex justify-center py-10">
            <Loader />
          </div>
        ) : smtpError ? (
          <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-5 py-4 text-sm text-red-700 dark:text-red-300">
            {smtpError}
          </div>
        ) : smtpConfig ? (
          <SmtpConfigCard config={smtpConfig} />
        ) : (
          <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900/30 px-5 py-10 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              No SMTP server configured yet. Add one to enable email notifications.
            </p>
          </div>
        )}
      </section>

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
        onSuccess={fetchSmtpConfig}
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
