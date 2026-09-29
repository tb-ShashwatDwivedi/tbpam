import { useEffect, useState } from "react";
import { Loader, Modal } from "@tb/cybersio-platform-shared";
import { Pencil } from "lucide-react";
import toast from "react-hot-toast";
import { deleteApiData, getApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import CreateSyslog from "./CreateSyslog";

const SyslogConfiguration = () => {
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editConfig, setEditConfig] = useState(null);
  const [deleteConfig, setDeleteConfig] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [syncStatus, setSyncStatus] = useState("");

  const syncStatusLabel = {
    in_sync: "In sync",
    reconciled_from_file: "Synced from server file",
    cleared: "Disabled",
    file_only: "Applied to file only",
  };

  const fetchSyslogConfigurations = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getApiData(PAM_BACKEND_API.SYSLOG_CONFIGURATION);
      const data = response?.data;
      setSyncStatus(response?.syncStatus || "");
      if (response?.syncStatus === "reconciled_from_file") {
        toast.success("Syslog settings were updated from guacamole.properties");
      }
      const normalized =
        Array.isArray(data) && data.length
          ? data
          : data
            ? [data]
            : [];
      setConfigs(normalized);
    } catch (err) {
      if (err?.response?.status === 404) {
        setConfigs([]);
        setError("");
        return;
      }
      console.error("Fetch syslog configuration failed:", err);
      const message =
        err?.response?.data?.message ||
        "Failed to load syslog configuration. Please try again later.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSyslogConfigurations();
  }, []);

  const openCreate = () => {
    setEditConfig(null);
    setIsFormOpen(true);
  };

  const openEdit = (item) => {
    setEditConfig(item);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditConfig(null);
  };

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await deleteApiData(PAM_BACKEND_API.SYSLOG_CONFIGURATION);
      toast.success("Syslog configuration removed");
      setSyncStatus("cleared");
      setConfigs([]);
      setDeleteConfig(null);
    } catch (err) {
      const message =
        err?.response?.data?.message || "Failed to remove syslog configuration";
      toast.error(message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-4 gap-4">
        <div>
          <p className="text-lg font-semibold text-gray-700 dark:text-white">
            Syslog Configuration
          </p>
          {syncStatus && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Sync: {syncStatusLabel[syncStatus] || syncStatus}
            </p>
          )}
        </div>
        <button
          type="button"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
          onClick={openCreate}
          disabled={configs.length > 0}
        >
          Create Syslog Configuration
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader />
        </div>
      ) : error ? (
        <div className="text-red-500 text-center py-4 text-sm">{error}</div>
      ) : (
        <div className="overflow-x-auto bg-white dark:bg-gray-900 rounded-lg shadow border border-gray-200 dark:border-gray-700">
          {configs.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
              No syslog configurations found.
            </div>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  <th className="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                    Name
                  </th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                    Host
                  </th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                    Port
                  </th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                    Protocol
                  </th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                    Format
                  </th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                    Updated At
                  </th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {configs.map((item, index) => (
                  <tr
                    key={item.id || item.syslogName || index}
                    className="border-t border-gray-100 dark:border-gray-800"
                  >
                    <td className="px-4 py-2 text-gray-800 dark:text-gray-100">
                      {item.syslogName || item.name || "-"}
                    </td>
                    <td className="px-4 py-2 text-gray-800 dark:text-gray-100">
                      {item.host || "-"}
                    </td>
                    <td className="px-4 py-2 text-gray-800 dark:text-gray-100">
                      {item.port ?? "-"}
                    </td>
                    <td className="px-4 py-2 uppercase text-gray-800 dark:text-gray-100">
                      {item.protocol || "-"}
                    </td>
                    <td className="px-4 py-2 uppercase text-gray-800 dark:text-gray-100">
                      {item.format || "-"}
                    </td>
                    <td className="px-4 py-2 text-gray-600 dark:text-gray-300">
                      {item.updatedAt
                        ? new Date(item.updatedAt).toLocaleString()
                        : "-"}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 dark:text-blue-400"
                          onClick={() => openEdit(item)}
                        >
                          <Pencil className="h-4 w-4" />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="text-red-600 hover:text-red-800 dark:text-red-400 text-sm"
                          onClick={() => setDeleteConfig(item)}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editConfig ? "Edit Syslog Configuration" : "Create Syslog Configuration"}
        size="lg"
      >
        <CreateSyslog
          initialConfig={editConfig}
          onSuccess={() => {
            fetchSyslogConfigurations();
            closeForm();
          }}
        />
      </Modal>

      <Modal
        isOpen={Boolean(deleteConfig)}
        onClose={() => !isDeleting && setDeleteConfig(null)}
        title="Remove Syslog Configuration?"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Removing <span className="font-semibold text-gray-900 dark:text-white">
              {deleteConfig?.syslogName || deleteConfig?.name || "this syslog configuration"}
            </span> will disable it.
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
              onClick={() => setDeleteConfig(null)}
              disabled={isDeleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Removing..." : "Remove"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SyslogConfiguration;
