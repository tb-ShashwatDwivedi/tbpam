import React, { useCallback, useMemo, useState } from "react";
import { useCommandLogSync } from "../../../hooks/useCommandLogSync.js";
import { Table, DebouncedSearchBox, Card } from "@tb/cybersio-platform-shared";
import { Download } from "lucide-react";
import { CommandAuditLogHeaderCells } from "./CommandAuditLogHeaderCells.jsx";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api.js";
import { exportLogs, EXPORT_FORMATS } from "../../../utils/export_logs.js";

const DAY_OPTIONS = [
  { value: "1d", label: "1 day" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];

const CommandAuditLogs = () => {
  const [searchQuery, setSearchQuery] = useState("");
 
  const [exportDays, setExportDays] = useState("1d");
  const [exportFormat, setExportFormat] = useState(EXPORT_FORMATS.CSV);
  const [reloadKey, setReloadKey] = useState(0);
  const refreshLogs = useCallback(() => setReloadKey((k) => k + 1), []);
  useCommandLogSync(refreshLogs);

  const tableExtraParams = useMemo(
    () => ({ type: "audit", interval: exportDays }),
    [exportDays]
  );

  const handleExport = () => {
    exportLogs(PAM_BACKEND_API.EXPORT_COMMAND_AUDIT_LOGS, {
      interval: exportDays,
      format: exportFormat,
      type: "audit",
      filenameBase: "command_audit_logs",
      search: searchQuery,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-2 gap-4">
        <div className="w-full lg:w-1/3">
          <h2 className="text-2xl font-bold text-gray-700 dark:text-white mb-1">
            Command Audit Logs
          </h2>
          <p className="text-base text-gray-500 dark:text-gray-400">
            Blocked, restricted, and dangerous commands from asset sessions
          </p>
        </div>
      </div>

      <Card className="flex md:flex-row md:items-center justify-between gap-4 px-4 py-3 shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900">
        <div className="w-full md:max-w-md">
          <DebouncedSearchBox
            setSearchQuery={setSearchQuery}
            placeholder="Search by command, user, or device..."
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 justify-end">
         
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Time range
            </span>
            <select
              value={exportDays}
              onChange={(e) => {
                setExportDays(e.target.value);
                setReloadKey((k) => k + 1);
              }}
              className="block w-32 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
              aria-label="Time range"
            >
              {DAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              File type
            </span>
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value)}
              className="block w-28 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
              aria-label="Export format"
            >
              <option value={EXPORT_FORMATS.CSV}>CSV</option>
              <option value={EXPORT_FORMATS.PDF}>PDF</option>
            </select>
          </div>
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-800 px-3 py-2 text-sm font-medium text-white hover:bg-slate-900 transition-colors"
            onClick={handleExport}
          >
            <Download className="w-4 h-4" />
            Export
          </button>
        </div>
      </Card>

      <Table
        apiEndpoint={PAM_BACKEND_API.COMMAND_AUDIT_LOGS}
        extraParams={tableExtraParams}
        refreshTrigger={reloadKey}
        responseDataKey="logs"
        columns={CommandAuditLogHeaderCells()}
        showColumnSelector={false}
        max={10}
        pagination
        searchQuery={searchQuery}
        emptyMessage="No audit logs found"
        hover
      />
    </div>
  );
};

export default CommandAuditLogs;
