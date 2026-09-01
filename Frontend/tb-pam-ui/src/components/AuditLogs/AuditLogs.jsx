import React, { useEffect, useState } from "react";
import { Table, DebouncedSearchBox, Card } from "@tb/cybersio-platform-shared";
import { RefreshCw, Download } from "lucide-react";
import { AuditLogsHeaderCells } from "./AuditLogsHeaderCells";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { getApiData } from "../../utils/api_new";
import { exportLogs, EXPORT_FORMATS } from "../../utils/export_logs";

const initialStats = [
  {
    key: "total",
    label: "Total Logs",
    description: "All login and session events",
    badgeColor: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
    pillColor:
      "bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300",
  },
  {
    key: "success",
    label: "Successful",
    description: "Completed logins",
    badgeColor:
      "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
    pillColor:
      "bg-green-50 text-green-600 dark:bg-green-900/40 dark:text-green-300",
  },
  {
    key: "failed",
    label: "Failed",
    description: "Rejected logins",
    badgeColor: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
    pillColor:
      "bg-red-50 text-red-600 dark:bg-red-900/40 dark:text-red-300",
  },
  {
    key: "blocked",
    label: "Blocked",
    description: "Policy or security blocks",
    badgeColor:
      "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    pillColor:
      "bg-amber-50 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300",
  },
];

const resolvePageNumber = (arg1, arg2) => {
  if (typeof arg2 === "number" && !Number.isNaN(arg2)) {
    return Math.max(0, arg2);
  }

  if (typeof arg1 === "number" && !Number.isNaN(arg1)) {
    return Math.max(0, arg1);
  }

  if (typeof arg1 === "string" && arg1.trim() !== "") {
    const parsed = parseInt(arg1, 10);
    return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
  }

  if (arg1 && typeof arg1 === "object") {
    const raw = arg1.page ?? arg1.currentPage;
    if (typeof raw === "number" && !Number.isNaN(raw)) {
      return Math.max(0, raw);
    }
    if (typeof raw === "string" && raw.trim() !== "") {
      const parsed = parseInt(raw, 10);
      return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
    }
  }

  return 0;
};

const AuditLogs = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [timeRange, setTimeRange] = useState("1d");
  const [stats, setStats] = useState({
    total: 0,
    success: 0,
    failed: 0,
    blocked: 0,
  });
  const [loadingStats, setLoadingStats] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [totalRecords, setTotalRecords] = useState(0);
  const [exportFormat, setExportFormat] = useState(EXPORT_FORMATS.CSV);

  const limit = 10;

  const fetchStats = async () => {
    try {
      setLoadingStats(true);

      // ---------- stats ----------
      const statsData = await getApiData(PAM_BACKEND_API.LOGIN_LOGS_DATA, {
        interval: timeRange,
      });
      const statsPayload = statsData?.data || statsData || {};

      setStats({
        total: statsPayload?.total_logs ?? statsPayload?.total ?? 0,
        success:
          statsPayload?.successful_logins ??
          statsPayload?.success_logs ??
          statsPayload?.success ??
          0,
        failed:
          statsPayload?.rejected_logins ??
          statsPayload?.failed_logs ??
          statsPayload?.failed ??
          0,
        blocked:
          statsPayload?.blocked_logins ??
          statsPayload?.blocked_logs ??
          statsPayload?.blocked ??
          0,
      });
    } catch (error) {
      console.error("Failed to load audit log stats", error);
    } finally {
      setLoadingStats(false);
    }
  };

  const fetchTableData = async () => {
    try {
      setIsLoading(true);

      const tableData = await getApiData(
        PAM_BACKEND_API.AUDIT_LOGS(
          searchQuery || "",
          limit,
          page,
          timeRange
        )
      );


      setRows(tableData?.data || []);
      setTotalRecords(tableData?.pagination?.totalRecords || 0);
    } catch (error) {
      console.error("Failed to load audit log data", error);
      if (error?.response?.data) {
        console.log("Audit logs API error payload:", error.response.data);
      }
    } finally {
      setIsLoading(false);
    }
  };


  // Fetch table data when dependencies change
  useEffect(() => {
    fetchStats();
    fetchTableData();
  }, [searchQuery, page, reloadKey, timeRange]);

  const handleRefresh = () => {
    fetchStats();
    setReloadKey((prev) => prev + 1);
  };

  // Table may call onPageChange(event, page) or onPageChange(page)
  const handlePageChange = (arg1, arg2) => {
    setPage(resolvePageNumber(arg1, arg2));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-white">
            Audit Logs
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Privileged Access Management – Login/Logout Monitoring
          </p>
        </div>
      </div>

      {/* ---------- stats cards ---------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {initialStats.map((item) => (
          <Card
            key={item.key}
            className="flex items-center justify-between px-4 py-4 shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900"
          >
            <div>
              <div
                className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${item.badgeColor}`}
              >
                {item.label}
              </div>
              <p className="mt-3 text-2xl font-semibold text-gray-900 dark:text-white">
                {loadingStats ? "—" : stats[item.key] ?? 0}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {item.description}
              </p>
            </div>
          </Card>
        ))}
      </div>

      {/* ---------- controls ---------- */}
      <Card className="flex md:flex-row md:items-center justify-between gap-4 px-4 py-3 shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900">
        <div className="w-full md:max-w-md">
          <DebouncedSearchBox
            setSearchQuery={(v) => {
              setPage(0); // Reset to first page on search
              setSearchQuery(v);
            }}
            placeholder="Search by username, IP, or session ID..."
          />
        </div>

        <div className="flex md:flex-row gap-3 items-stretch md:items-center md:justify-end w-full md:w-auto">
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Export range
            </span>
            <select
              value={timeRange}
              onChange={(e) => {
                setPage(0); // Reset to first page on filter change
                setTimeRange(e.target.value);
              }}
              className="block w-32 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
            >
              <option value="1d">Last 1 day</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </div>

          <div className="flex flex-row gap-2 md:gap-3 justify-end items-center">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Export as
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
              onClick={() =>
                exportLogs(PAM_BACKEND_API.LOGIN_LOGS_INTERVAL, {
                  interval: timeRange,
                  format: exportFormat,
                  search:searchQuery
                })
              }
            >
              <Download className="w-4 h-4" />
              Export
            </button>
          </div>
        </div>
      </Card>

      {/* ---------- table ---------- */}
      <Table
        key={reloadKey}
        data={rows}
        columns={AuditLogsHeaderCells()}
        showColumnSelector={false}
        max={limit}
        pagination={true}
        loading={isLoading}
        dataLoading={isLoading}
        total={totalRecords}
        page={page}
        onPageChange={handlePageChange}
        pamToken={true}
        externalPagination={true}
      />
    </div>
  );
};

export default AuditLogs;