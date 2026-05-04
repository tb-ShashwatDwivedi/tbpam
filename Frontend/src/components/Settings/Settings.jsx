import { useState, useCallback } from "react";
import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import { postApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import toast from "react-hot-toast";
import { SettingsHeaderCells } from "./SettingsHeaderCells";

const AUTH_MODES = [
  { value: "static", label: "Static" },
  { value: "vault", label: "Vault" },
  { value: "domain", label: "Domain" },
];

const Settings = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAuthMode, setSelectedAuthMode] = useState(null);
  const [selectedConnectionIds, setSelectedConnectionIds] = useState(new Set());
  const [currentPageRows, setCurrentPageRows] = useState([]);
  const [reload, setReload] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const onToggleSelection = useCallback((connectionId) => {
    setSelectedConnectionIds((prev) => {
      const next = new Set(prev);
      if (next.has(connectionId)) next.delete(connectionId);
      else next.add(connectionId);
      return next;
    });
  }, []);

  const onSelectAll = useCallback(() => {
    if (!currentPageRows.length) return;
    const ids = currentPageRows
      .map((r) => r?.connection_id ?? r?.id)
      .filter((id) => id != null);
    const allSelected = ids.every((id) => selectedConnectionIds.has(id));
    setSelectedConnectionIds((prev) => {
      const next = new Set(prev);
      if (allSelected) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  }, [currentPageRows, selectedConnectionIds]);

  const selectAllChecked =
    currentPageRows.length > 0 &&
    currentPageRows
      .map((r) => r?.connection_id ?? r?.id)
      .every((id) => id != null && selectedConnectionIds.has(id));
  const selectAllIndeterminate =
    currentPageRows.length > 0 &&
    !selectAllChecked &&
    currentPageRows.some(
      (r) => selectedConnectionIds.has(r?.connection_id ?? r?.id)
    );

  const handleApply = async () => {
    if (!selectedAuthMode) {
      toast.error("Please select an auth mode (Static, Vault, or Domain).");
      return;
    }
    const ids = Array.from(selectedConnectionIds);
    if (ids.length === 0) {
      toast.error("Please select at least one connection.");
      return;
    }

    setSubmitting(true);
    try {
      await postApiData(PAM_BACKEND_API.AUDIT_MODE_SWITCHING, {
        auth_mode: selectedAuthMode,
        connection_id: ids,
      });
      toast.success("Auth mode updated successfully.");
      setSelectedConnectionIds(new Set());
      setReload((r) => r + 1);
    } catch (err) {
      console.error(err);
      const msg = err?.response?.data?.message;
      toast.error(
        typeof msg === "string" ? msg : "Failed to update auth mode."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const columns = SettingsHeaderCells({
    selectedConnectionIds,
    onToggleSelection,
    currentPageRows,
    onSelectAll,
    selectAllChecked,
    selectAllIndeterminate,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
            Asset Settings
          </h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            Asset mode switching for connections
          </p>
        </div>
        <div className="w-80">
          <DebouncedSearchBox
            setSearchQuery={setSearchQuery}
            placeholder="Search by connection name..."
          />
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-4 shadow-sm">
        <div className="flex flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-shrink-0">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">
              Asset mode:
            </span>
            {AUTH_MODES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => setSelectedAuthMode(value)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${selectedAuthMode === value
                    ? "bg-blue-600 text-white shadow"
                    : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                  }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleApply}
            disabled={submitting}
            className="flex-shrink-0 px-5 py-2.5 rounded-lg bg-emerald-600 text-white font-medium text-sm hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {submitting ? "Applying…" : "Apply"}
          </button>
        </div>
        {selectedConnectionIds.size > 0 && (
          <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
            {selectedConnectionIds.size} connection(s) selected
          </p>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 shadow-sm overflow-hidden">
        <Table
          apiEndpoint={PAM_BACKEND_API.AUDIT_SETTINGS}
          columns={columns}
          showColumnSelector={false}
          max={10}
          pagination
          refreshTrigger={reload}
          searchQuery={searchQuery}
          emptyMessage="No connections found"
          setRowsData={setCurrentPageRows}
        />
      </div>
    </div>
  );
};

export default Settings;
