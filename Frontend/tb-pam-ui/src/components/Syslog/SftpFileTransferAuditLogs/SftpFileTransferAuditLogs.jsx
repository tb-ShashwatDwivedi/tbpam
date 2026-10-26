import { useState, useEffect, useMemo } from "react";
import { Table, Card, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import {
  Database,
  ArrowUpFromLine,
  ArrowDownToLine,
  Check,
  X,
  HardDrive,
  RefreshCw,
  Filter,
  Download,
} from "lucide-react";
import { SftpFileTransferHeaderCells } from "./SftpFileTransferHeaderCells";
import { getApiData } from "../../../utils/api_new";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import toast from "react-hot-toast";
import { exportLogs,EXPORT_FORMATS } from "../../../utils/export_logs";


const DAY_OPTIONS = [
  { value: "1d", label: "1 day" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];

const ACTION_OPTIONS = [
  { value: "", label: "All Actions" },
  { value: "upload", label: "Upload" },
  { value: "download", label: "Download" },
];

const LIMIT = 10;

const SftpFileTransferAuditLogs = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [exportDays, setExportDays] = useState("7d");
  const [exportFormat, setExportFormat] = useState(EXPORT_FORMATS.CSV);
  const [reloadKey, setReloadKey] = useState(0);
  const [stats, setStats] = useState({
    total_transfers: 0,
    uploads: 0,
    downloads: 0,
    successful: 0,
    failed: 0,
    total_bytes_transferred: 0,
  });

  const tableExtraParams = useMemo(
    () => ({
      interval: exportDays,
      ...(actionFilter ? { transfer_type: actionFilter } : {}),
    }),
    [exportDays, actionFilter],
  );

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await getApiData(PAM_BACKEND_API.SFTP_FILE_LOGS_STATS, {
          interval: exportDays,
        });
        if (res?.data) {
          setStats(res.data);
        }
      } catch (err) {
        console.error("SFTP file transfer stats fetch error:", err);
        const msg =
          err?.response?.data?.message ||
          "Failed to load SFTP file transfer statistics.";
        toast.error(msg);
      }
    };

    fetchStats();
  }, [reloadKey, exportDays]);

  const handleExport = () => {
      exportLogs(PAM_BACKEND_API.EXPORT_SFTP, {
        interval: exportDays,
        format: exportFormat,
        filenameBase: "sftp_file_transfer_logs",
        status: actionFilter,
        search: searchQuery,
      });
  };

  const handleRefresh = () => {
    setReloadKey((k) => k + 1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
            <Database className="w-6 h-6 text-slate-600 dark:text-slate-300" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
              SFTP File Transfer Audit Logs
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Track and monitor all file transfers in tbPAM
            </p>
          </div>
        </div>
      </div>

      {/* Summary stats – compact row, not large cards */}
      <div className="flex flex-wrap items-center gap-6 py-3 px-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900/50">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-gray-500 dark:text-gray-400" />
          <span className="text-sm text-gray-600 dark:text-gray-300">Total Transfers</span>
          <span className="text-sm font-semibold text-gray-900 dark:text-white">
            {stats.total_transfers}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <ArrowUpFromLine className="w-4 h-4 text-blue-500" />
          <span className="text-sm text-gray-600 dark:text-gray-300">Uploads</span>
          <span className="text-sm font-semibold text-gray-900 dark:text-white">
            {stats.uploads}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <ArrowDownToLine className="w-4 h-4 text-emerald-500" />
          <span className="text-sm text-gray-600 dark:text-gray-300">Downloads</span>
          <span className="text-sm font-semibold text-gray-900 dark:text-white">
            {stats.downloads}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-500" />
          <span className="text-sm text-gray-600 dark:text-gray-300">Completed</span>
          <span className="text-sm font-semibold text-gray-900 dark:text-white">
            {stats.successful}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <X className="w-4 h-4 text-red-500" />
          <span className="text-sm text-gray-600 dark:text-gray-300">Failed</span>
          <span className="text-sm font-semibold text-gray-900 dark:text-white">
            {stats.failed}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-gray-500 dark:text-gray-400" />
          <span className="text-sm text-gray-600 dark:text-gray-300">Total Data</span>
          <span className="text-sm font-semibold text-gray-900 dark:text-white">
            {stats.total_bytes_transferred} B
          </span>
        </div>
      </div>

      {/* Filters */}
      <Card className="flex flex-row flex-wrap items-center justify-between gap-4 px-4 py-3 shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900">
        <div className="w-full md:max-w-md">
          <DebouncedSearchBox
            setSearchQuery={setSearchQuery}
            placeholder="Search by username, asset, file name..."
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <Filter className="w-4 h-4 text-gray-500 dark:text-gray-400" />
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
            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setReloadKey((k) => k + 1);
              }}
              className="block w-36 rounded-md border border-gray-300 bg-gray-50 dark:bg-slate-800 px-3 py-2 text-sm text-gray-700 dark:text-gray-200 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600"
              aria-label="Filter by action"
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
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
            className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
            onClick={handleRefresh}
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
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

      {/* Table – live API data */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 shadow-sm overflow-hidden">
        <Table
          apiEndpoint={PAM_BACKEND_API.SFTP_FILE_LOGS}
          columns={SftpFileTransferHeaderCells()}
          showColumnSelector={false}
          max={LIMIT}
          pagination
          refreshTrigger={reloadKey}
          searchQuery={searchQuery}
          extraParams={tableExtraParams}
          emptyMessage="No SFTP file transfer logs found"
        />
      </div>
    </div>
  );
};

export default SftpFileTransferAuditLogs;
