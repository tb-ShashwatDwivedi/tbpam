import { Modal } from "@tb/cybersio-platform-shared";
import { EVENT_TYPE_LABELS } from "./notificationRuleConstants";

const PRIORITY_LABELS = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const ViewNotificationRuleModal = ({ isOpen, onClose, rule, onEdit }) => {
  if (!rule) return null;

  const emails = Array.isArray(rule?.recipients?.email) ? rule.recipients.email : [];
  const phones = Array.isArray(rule?.recipients?.phone) ? rule.recipients.phone : [];
  const channels = Array.isArray(rule?.channels) ? rule.channels : [];
  const eventLabel = EVENT_TYPE_LABELS[rule.event_type] || rule.event_type || "-";
  const priorityRaw = (rule.priority || "high").toLowerCase();
  const priorityLabel = PRIORITY_LABELS[priorityRaw] || priorityRaw;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="View Notification Rule"
      size="lg"
    >
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Full details of the notification rule.
      </p>
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
            Rule Name
          </label>
          <p className="text-gray-900 dark:text-gray-100 font-medium">
            {rule.rule_name ?? "-"}
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
              Event Type
            </label>
            <p className="text-gray-900 dark:text-gray-100">{eventLabel}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
              Priority
            </label>
            <p className="text-gray-900 dark:text-gray-100 capitalize">
              {priorityLabel}
            </p>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
            Status
          </label>
          <p className="text-gray-900 dark:text-gray-100">
            {rule.enabled ? "Enabled" : "Disabled"}
          </p>
        </div>
        {channels.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
              Channels
            </label>
            <p className="text-gray-900 dark:text-gray-100">
              {channels.join(", ")}
            </p>
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
            Recipients – Email
          </label>
          {emails.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 text-sm">None</p>
          ) : (
            <ul className="list-disc list-inside space-y-1 text-gray-900 dark:text-gray-100 text-sm">
              {emails.map((email, i) => (
                <li key={i}>{email}</li>
              ))}
            </ul>
          )}
        </div>

        {rule.filters && Object.keys(rule.filters).length > 0 && (
          <div>
            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
              Filters
            </label>
            <pre className="text-xs bg-gray-100 dark:bg-gray-800 rounded-lg p-3 text-gray-800 dark:text-gray-200 overflow-x-auto">
              {JSON.stringify(rule.filters, null, 2)}
            </pre>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-4 border-t border-gray-200 dark:border-gray-700">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
          >
            Close
          </button>
          {onEdit && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onEdit(rule)}
            >
              Edit
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ViewNotificationRuleModal;
