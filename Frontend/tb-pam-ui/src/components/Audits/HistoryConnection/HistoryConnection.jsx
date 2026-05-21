import { useState } from "react";
import { Table, DebouncedSearchBox, Card } from "@tb/cybersio-platform-shared";
import { Download } from "lucide-react";
import { HistoryConnectionHeaderCells } from "./HistoryConnectionHeaderCells";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import { exportLogs, EXPORT_FORMATS } from "../../../utils/export_logs";

const DAY_OPTIONS = [
  { value: "1d", label: "1 day" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];

const HistoryConnection = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [exportDays, setExportDays] = useState("1d");
  const [exportFormat, setExportFormat] = useState(EXPORT_FORMATS.CSV);
  const accessToken = localStorage.getItem("access_token");

  const handleExport = () => {
    exportLogs(PAM_BACKEND_API.EXPORT_HISTORY_CONNECTIONS, {
      interval: exportDays,
      format: exportFormat,
      search: searchQuery,
      filenameBase: "history_connections",
    });
  };

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">
            History Connections
          </h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            View all history connections.
          </p>
        </div>
      </div>

      <Card className="flex md:flex-row md:items-center justify-between gap-4 px-4 py-3 shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900">
        <div className="w-full md:max-w-md">
          <DebouncedSearchBox
            setSearchQuery={setSearchQuery}
            placeholder="Search by username / host..."
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 justify-end">
          {/* <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Filter
            </span>
            <select
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
              className="block w-32 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
              aria-label="Filter by days"
            >
              {DAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div> */}
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Export range
            </span>
            <select
              value={exportDays}
              onChange={(e) => setExportDays(e.target.value)}
              className="block w-32 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
              aria-label="Export range"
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
        apiEndpoint={PAM_BACKEND_API.HISTORY_CONNECTIONS}
        extraParams={{ interval: exportDays }}

        showColumnSelector={false}
        max={10}
        pagination={true}
        columns={HistoryConnectionHeaderCells(accessToken)}
        searchQuery={searchQuery}
        emptyMessage="No history connections found"
      />
    </>
  );
};

export default HistoryConnection;
