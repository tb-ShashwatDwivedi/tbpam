import { Modal } from "@tb/cybersio-platform-shared";

const DetailRow = ({ label, value, children }) => (
  <div className="grid grid-cols-1 sm:grid-cols-[8rem_1fr] gap-1 sm:gap-3 text-sm py-2 border-b border-gray-100 dark:border-gray-800 last:border-0">
    <dt className="text-gray-500 dark:text-gray-400 shrink-0 font-medium">{label}</dt>
    <dd className="text-gray-900 dark:text-gray-100 break-words">{children ?? value ?? "—"}</dd>
  </div>
);

const formatFieldLabel = (field) => {
  if (!field) return "—";
  const last = field.split(".").pop() || field;
  return last
    .replace(/^guac-/, "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const formatValue = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
};

const actionBadgeClass = (action = "") => {
  const normalized = action.toUpperCase();
  if (normalized.startsWith("CREATE")) {
    return "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300";
  }
  if (normalized.startsWith("UPDATE")) {
    return "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
  }
  if (normalized.startsWith("DELETE")) {
    return "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300";
  }
  return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
};

const formatActionLabel = (action) =>
  action ? String(action).replace(/_/g, " ") : "—";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

const UserActivityDetailModal = ({ isOpen, onClose, activity }) => {
  if (!activity) return null;

  const context = activity.context || {};
  const changes = Array.isArray(context.changes) ? context.changes : [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Activity #${activity.id}`}
      size="lg"
    >
      <div className="space-y-6 -mt-1">
        <section>
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-2">
            Overview
          </h3>
          <dl className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-slate-900/40 px-4">
            <DetailRow label="Performed by" value={context.performed_by} />
            <DetailRow label="Source IP" value={context.source_ip?.slice(7)} />
            <DetailRow label="Event type" value={activity.event_type} />
            <DetailRow label="Action">
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${actionBadgeClass(context.action)}`}
              >
                {formatActionLabel(context.action)}
              </span>
            </DetailRow>
            <DetailRow label="Target" value={context.target} />
            <DetailRow label="Protocol" value={context.protocol} />
            <DetailRow label="Detail" value={context.detail || activity.message} />
            <DetailRow label="Performed at" value={formatDateTime(context.performed_at)} />
            <DetailRow label="Created at" value={formatDateTime(activity.created_at)} />
          </dl>
        </section>

        {changes.length > 0 && (
          <section>
            <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-2">
              Changes
            </h3>
            <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-100 dark:bg-slate-800 text-left">
                    <tr>
                      <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-300">
                        Field
                      </th>
                      <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-300">
                        Previous
                      </th>
                      <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-300">
                        New
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {changes.map((change, index) => (
                      <tr
                        key={`${change.field}-${index}`}
                        className="bg-white dark:bg-slate-900/60"
                      >
                        <td className="px-4 py-2.5 font-medium text-gray-800 dark:text-gray-100 whitespace-nowrap">
                          {formatFieldLabel(change.field)}
                        </td>
                        <td className="px-4 py-2.5 text-gray-600 dark:text-gray-400 break-all">
                          {formatValue(change.before)}
                        </td>
                        <td className="px-4 py-2.5 text-gray-900 dark:text-gray-100 break-all">
                          {formatValue(change.after)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {changes.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            No field-level changes recorded for this activity.
          </p>
        )}
      </div>

      <div className="flex justify-end pt-4">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
};

export default UserActivityDetailModal;
