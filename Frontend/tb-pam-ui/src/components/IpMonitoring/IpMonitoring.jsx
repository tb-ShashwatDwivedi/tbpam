import React, { useState, useEffect, useMemo } from "react";
import { Table, Card, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import { RefreshCw, Download } from "lucide-react";
import { exportLogs, EXPORT_FORMATS } from "../../utils/export_logs";
import { IpMonitoringHeaderCells } from "./IpMonitoringHeaderCells";
import { ThreatLogsHeaderCells } from "./ThreatLogsHeaderCells";
import CreateEditIpMonitoring from "./CreateEditIpMonitoring";
import ConfirmDialog, { handleDeleteRow } from "../../utils/delete_table_item";
import { getApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const LIMIT = 10;

const REPUTATION_OPTIONS = [
  { value: "", label: "All" },
  { value: "clean", label: "Clean" },
  { value: "malicious", label: "Malicious" },
  // { value: "suspicious", label: "Suspicious" },
];

const SOURCE_OPTIONS = [
  { value: "", label: "All" },
  { value: "threat-intelligence", label: "Threat Intelligence" },
  { value: "manual-blacklist", label: "Manual Blacklist" },
  { value: "updated-feed", label: "Updated Feed" },
  { value: "dummy-feed", label: "Dummy Feed" },
];

/** Location: show city if public, "Private" if type is private */
const formatLocation = (loc) => {
  if (!loc) return "-";
  if (loc.type === "private") return "Private";
  return loc.city || loc.country || "-";
};

/** Map API row to table row (ip -> ip_address, location object -> display string) */
const mapApiRow = (r) => ({
  ...r,
  ip_address: r.ip ?? r.ip_address,
  location: formatLocation(r.location),
});

const TAB_IP_REPUTATION = "ip-reputation";
const TAB_THREAT_LOGS = "threat-logs";

const THREAT_LOGS_INTERVAL_OPTIONS = [
  { value: "1d", label: "1 day" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];

const IpMonitoring = () => {
  const [activeTab, setActiveTab] = useState(TAB_IP_REPUTATION);
  const [rows, setRows] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [reputationFilter, setReputationFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [page, setPage] = useState(0);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);

  // Threat Logs tab state
  const [threatLogsRows, setThreatLogsRows] = useState([]);
  const [threatLogsSearch, setThreatLogsSearch] = useState("");
  const [threatLogsPage, setThreatLogsPage] = useState(0);
  const [threatLogsReload, setThreatLogsReload] = useState(0);
  const [threatLogsLoading, setThreatLogsLoading] = useState(false);
  const [threatLogsTotal, setThreatLogsTotal] = useState(0);
  const [threatLogsInterval, setThreatLogsInterval] = useState("1d");
  const [threatLogsExportFormat, setThreatLogsExportFormat] = useState(EXPORT_FORMATS.CSV);

  const fetchTableData = async () => {
    setIsLoading(true);
    try {
      const url = PAM_BACKEND_API.IP_REPUTATION_LIST(
        page,
        LIMIT,
        searchQuery || "",
        reputationFilter || "",
        sourceFilter || ""
      );
      const res = await getApiData(url);
      const data = Array.isArray(res?.data) ? res.data : [];
      setRows(data.map(mapApiRow));
      const pag = res?.pagination;
      setTotalRecords(pag?.totalRecords ?? data.length);
    } catch (err) {
      console.error("IP reputation fetch error:", err);
      setRows([]);
      setTotalRecords(0);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTableData();
  }, [reloadKey, page, searchQuery, reputationFilter, sourceFilter]);

  const fetchThreatLogs = async () => {
    setThreatLogsLoading(true);
    try {
      const url = PAM_BACKEND_API.THREAT_LOGS(
        threatLogsPage,
        LIMIT,
        threatLogsSearch || "",
        threatLogsInterval || ""
      );
      const res = await getApiData(url);
      const data = Array.isArray(res?.data) ? res.data : [];
      setThreatLogsRows(data);
      const pag = res?.pagination;
      setThreatLogsTotal(pag?.totalRecords ?? data.length);
    } catch (err) {
      console.error("Threat logs fetch error:", err);
      setThreatLogsRows([]);
      setThreatLogsTotal(0);
    } finally {
      setThreatLogsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === TAB_THREAT_LOGS) {
      fetchThreatLogs();
    }
  }, [activeTab, threatLogsReload, threatLogsPage, threatLogsSearch, threatLogsInterval]);

  const handleRefresh = () => {
    setReloadKey((prev) => prev + 1);
  };

  const handleThreatLogsRefresh = () => {
    setThreatLogsReload((prev) => prev + 1);
  };

  const handleThreatLogsPageChange = (newPage) => {
    setThreatLogsPage(newPage);
  };

  const handleThreatLogsExport = () => {
    exportLogs(PAM_BACKEND_API.THREAT_LOGS_EXPORT, {
      interval: threatLogsInterval,
      format: threatLogsExportFormat,
      type: "threat_logs",
      filenameBase: "threat_logs",
    });
  };

  const handlePageChange = (newPage) => {
    setPage(newPage);
  };

  const editingRow = useMemo(() => {
    if (!editingId) return null;
    return rows.find((r) => r.id === editingId) || null;
  }, [rows, editingId]);

  const onDeleteClick = (id) => {
    setPendingDeleteId(id);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (!pendingDeleteId) return;
    handleDeleteRow(
      pendingDeleteId,
      PAM_BACKEND_API.IP_MONITORING_DELETE(pendingDeleteId),
      {
        successMessage: "IP monitoring entry deleted successfully",
        errorMessage: "Failed to delete IP monitoring entry",
        onSuccess: () => setReloadKey((prev) => prev + 1),
      }
    );
    setDeleteDialogOpen(false);
    setPendingDeleteId(null);
  };

  const handleFormSuccess = ({ type, data }) => {
    setReloadKey((prev) => prev + 1);
    setIsOpen(false);
    setIsEdit(false);
    setEditingId(null);
  };

  const openCreate = () => {
    setIsEdit(false);
    setEditingId(null);
    setIsOpen(true);
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-800 dark:text-white">
              Ip Reputation
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              {activeTab === TAB_IP_REPUTATION
                ? "Monitor IP addresses, locations, reputation, score and expiry"
                : "View threat and login activity logs"}
            </p>
          </div>
          <div className="flex flex-row gap-2 items-center">
            {activeTab === TAB_IP_REPUTATION && (
              <button
                type="button"
                className="table-buttons"
                onClick={openCreate}
              >
                Create
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200 dark:border-gray-700">
          <nav className="flex gap-1" aria-label="Tabs">
            <button
              type="button"
              onClick={() => setActiveTab(TAB_IP_REPUTATION)}
              className={`px-4 py-2 text-sm font-medium rounded-t-md border-b-2 transition-colors ${
                activeTab === TAB_IP_REPUTATION
                  ? "border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400 bg-white dark:bg-slate-900"
                  : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
              }`}
            >
              IP Reputation
            </button>
            <button
              type="button"
              onClick={() => setActiveTab(TAB_THREAT_LOGS)}
              className={`px-4 py-2 text-sm font-medium rounded-t-md border-b-2 transition-colors ${
                activeTab === TAB_THREAT_LOGS
                  ? "border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400 bg-white dark:bg-slate-900"
                  : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
              }`}
            >
              Threat Logs
            </button>
          </nav>
        </div>

        {activeTab === TAB_IP_REPUTATION && (
          <>
            <Card className="flex flex-row flex-wrap items-center justify-between gap-4 px-4 py-3 shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900">
              <div className="w-full md:max-w-md">
                <DebouncedSearchBox
                  setSearchQuery={(v) => {
                    setPage(0);
                    setSearchQuery(v);
                  }}
                  placeholder="Search by IP, location or reputation..."
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1">
                  {/* <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Reputation</span> */}
                  {/* <select
                    value={reputationFilter}
                    onChange={(e) => {
                      setPage(0);
                      setReputationFilter(e.target.value);
                    }}
                    className="block w-36 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
                    aria-label="Filter by reputation"
                  >
                    {REPUTATION_OPTIONS.map((opt) => (
                      <option key={opt.value || "all"} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select> */}
                </div>
                {/* <div className="flex items-center gap-1">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Source</span>
                  <select
                    value={sourceFilter}
                    onChange={(e) => {
                      setPage(0);
                      setSourceFilter(e.target.value);
                    }}
                    className="block w-40 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
                    aria-label="Filter by source"
                  >
                    {SOURCE_OPTIONS.map((opt) => (
                      <option key={opt.value || "all"} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div> */}
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                  onClick={handleRefresh}
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh
                </button>
              </div>
            </Card>

            <Card className="overflow-hidden shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900">
              <Table
                key={reloadKey}
                data={rows}
                columns={IpMonitoringHeaderCells(
                  setIsOpen,
                  setIsEdit,
                  setEditingId,
                  onDeleteClick
                )}
                showColumnSelector={false}
                max={LIMIT}
                pagination={true}
                loading={isLoading}
                dataLoading={isLoading}
                total={totalRecords}
                page={page}
                onPageChange={handlePageChange}
                pamToken={true}
                externalPagination={true}
                emptyMessage="No IP monitoring entries found"
              />
            </Card>
          </>
        )}

        {activeTab === TAB_THREAT_LOGS && (
          <>
            <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
              Threat Logs
            </h2>
            <Card className="flex flex-row flex-wrap items-center justify-between gap-4 px-4 py-3 shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900">
              <div className="w-full md:max-w-md">
                <DebouncedSearchBox
                  setSearchQuery={(v) => {
                    setThreatLogsPage(0);
                    setThreatLogsSearch(v);
                  }}
                  placeholder="Search by username, IP..."
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Filter
                  </span>
                  <select
                    value={threatLogsInterval}
                    onChange={(e) => {
                      setThreatLogsPage(0);
                      setThreatLogsInterval(e.target.value);
                    }}
                    className="block w-32 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
                    aria-label="Filter by period"
                  >
                    {THREAT_LOGS_INTERVAL_OPTIONS.map((opt) => (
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
                    value={threatLogsExportFormat}
                    onChange={(e) => setThreatLogsExportFormat(e.target.value)}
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
                  onClick={handleThreatLogsExport}
                >
                  <Download className="w-4 h-4" />
                  Export
                </button>
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                  onClick={handleThreatLogsRefresh}
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh
                </button>
              </div>
            </Card>

            <Card className="overflow-hidden shadow-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900">
              <Table
                key={threatLogsReload}
                data={threatLogsRows}
                columns={ThreatLogsHeaderCells()}
                showColumnSelector={false}
                max={LIMIT}
                pagination={true}
                loading={threatLogsLoading}
                dataLoading={threatLogsLoading}
                total={threatLogsTotal}
                page={threatLogsPage}
                onPageChange={handleThreatLogsPageChange}
                pamToken={true}
                externalPagination={true}
                emptyMessage="No threat logs found"
              />
            </Card>
          </>
        )}
      </div>

      {isOpen && (
        <CreateEditIpMonitoring
          isOpen={isOpen}
          setIsOpen={setIsOpen}
          isEdit={isEdit}
          editingRow={editingRow}
          onSuccess={handleFormSuccess}
        />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete IP Monitoring"
        message={`Do you want to delete this IP monitoring entry? This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setPendingDeleteId(null);
        }}
      />
    </>
  );
};

export default IpMonitoring;
