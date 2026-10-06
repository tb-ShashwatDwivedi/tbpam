import { createElement, useCallback, useEffect, useMemo, useState } from 'react';
import { Table, Loader, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { Ban, Bug, Download, LockOpen, RefreshCw, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { exportLogs, EXPORT_FORMATS } from '../../utils/export_logs';
import { FileActivityLogHeaderCells } from './FileActivityLogHeaderCells';
import {
  ACTION_FILTER_OPTIONS,
  DIRECTION_OPTIONS,
  FILE_SCAN_EXPORT_COLUMNS,
  SCAN_RESULT_OPTIONS,
  SCAN_STATUS_OPTIONS,
  toFileScanExportRow,
} from './fileActivityLogConstants';

const PAGE_SIZE = 10;

const DAY_OPTIONS = [
  { value: '1d', label: '1 day' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

const resolvePageNumber = (arg1, arg2) => {
  const candidate =
    arg2 ??
    (arg1 && typeof arg1 === 'object'
      ? arg1.selected ?? arg1.page ?? arg1.currentPage
      : arg1);
  const parsed = Number.parseInt(candidate, 10);
  if (Number.isFinite(parsed)) return Math.max(0, parsed);
  return 0;
};

const StatCard = ({ icon, value, label, iconWrapClass, iconClass }) => (
  <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/50">
    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${iconWrapClass}`}>
      {createElement(icon, { className: `h-5 w-5 ${iconClass}` })}
    </div>
    <div>
      <p className="text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  </div>
);

const FilterSelect = ({ label, value, onChange, options }) => (
  <div className="min-w-[140px] flex-1">
    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
      {label}
    </label>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      {options.map((opt) => (
        <option key={opt.value || 'all'} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  </div>
);

const aggregateStatsFromRows = (rows = []) => {
  const stats = { malicious: 0, pendingReview: 0, allowed: 0, blocked: 0 };

  rows.forEach((row) => {
    const scanResult = String(row?.scanResult ?? '').toLowerCase();
    const scanStatus = String(row?.scanStatus ?? '').toLowerCase();
    const action = String(row?.action ?? '').toLowerCase();

    if (scanResult === 'malicious') stats.malicious += 1;
    if (scanStatus === 'pending_review' || action === 'pending_approval') stats.pendingReview += 1;
    if (scanStatus === 'allowed' || action === 'allowed') stats.allowed += 1;
    if (scanStatus === 'blocked' || action === 'blocked') stats.blocked += 1;
  });

  return stats;
};

const FileActivityLog = () => {
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({
    malicious: 0,
    pendingReview: 0,
    allowed: 0,
    blocked: 0,
  });
  const [loading, setLoading] = useState(true);
  const [scanResultFilter, setScanResultFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [exportDays, setExportDays] = useState('30d');
  const [exportFormat, setExportFormat] = useState(EXPORT_FORMATS.CSV);
  const [statusFilter, setStatusFilter] = useState('');


  const listParams = useCallback(() => {
    const params = { interval: exportDays };
    if (searchQuery) params.search = searchQuery;
    if (scanResultFilter) params.scanResult = scanResultFilter;
    if (directionFilter) params.direction = directionFilter;
    if (actionFilter) params.action = actionFilter;
    if (statusFilter) params.status = statusFilter;
    return params;
  }, [exportDays, searchQuery, scanResultFilter, statusFilter, directionFilter, actionFilter]);

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const params = listParams();

      const [eventsRes, statsRes] = await Promise.all([
        getApiData(PAM_BACKEND_API.FILE_SCAN_EVENTS(page + 1, PAGE_SIZE, params)),
        getApiData(PAM_BACKEND_API.FILE_SCAN_EVENT_STATS, { interval: '30d' }),
      ]);

      const nextRows = Array.isArray(eventsRes?.data) ? eventsRes.data : [];
      setRows(nextRows);
      setTotal(eventsRes?.pagination?.total ?? 0);
      setStats(statsRes?.data || aggregateStatsFromRows(nextRows));
      setLastUpdatedAt(new Date());
    } catch (err) {
      console.error('Fetch file scan events failed:', err);
      if (!silent) {
        toast.error(err?.response?.data?.message || 'Failed to load file activity log');
        setRows([]);
        setTotal(0);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, listParams]);

  useEffect(() => {
    fetchData();
    const interval = window.setInterval(() => fetchData({ silent: true }), 10000);
    return () => window.clearInterval(interval);
  }, [fetchData]);

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  const resetPage = () => setPage(0);

  const handleExport = () => {
    exportLogs(PAM_BACKEND_API.FILE_SCAN_EVENTS_EXPORT, {
      ...listParams(),
      format: exportFormat,
      filenameBase: 'file_activity_log',
      columns: FILE_SCAN_EXPORT_COLUMNS,
      transformRow: toFileScanExportRow,
    });
  };

  const columns = useMemo(() => FileActivityLogHeaderCells(), []);

  if (loading && rows.length === 0) {
    return (
      <div className="flex min-h-[240px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">File Activity Log</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            SFTP scan decisions, sandbox analysis, and actual transfer outcomes
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Auto-refreshes every 10 seconds
            {lastUpdatedAt ? ` · Last updated ${lastUpdatedAt.toLocaleTimeString()}` : ''}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary whitespace-nowrap"
          onClick={() => fetchData()}
          disabled={loading}
        >
          <RefreshCw className={`mr-1 inline h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Bug}
          value={stats.malicious ?? 0}
          label="Malicious"
          iconWrapClass="bg-red-50 dark:bg-red-500/10"
          iconClass="text-red-600 dark:text-red-400"
        />
        <StatCard
          icon={Ban}
          value={stats.blocked ?? 0}
          label="Blocked"
          iconWrapClass="bg-orange-50 dark:bg-orange-500/10"
          iconClass="text-orange-600 dark:text-orange-400"
        />
        <StatCard
          icon={LockOpen}
          value={stats.allowed ?? 0}
          label="Allowed"
          iconWrapClass="bg-emerald-50 dark:bg-emerald-500/10"
          iconClass="text-emerald-600 dark:text-emerald-400"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 p-4 dark:border-slate-700">
          <div className="w-full md:max-w-md">
            <DebouncedSearchBox
              setSearchQuery={(value) => {
                setSearchQuery(value);
                resetPage();
              }}
              placeholder="Search file name, user, source, destination..."
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 justify-end">
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Time range
              </span>
              <select
                value={exportDays}
                onChange={(e) => {
                  setExportDays(e.target.value);
                  resetPage();
                }}
                className="block w-32 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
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
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                File type
              </span>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value)}
                className="block w-28 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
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
        </div>

        <div className="flex flex-wrap gap-4 border-b border-slate-200 p-4 dark:border-slate-700">
          <FilterSelect
            label="Scan Result"
            value={scanResultFilter}
            onChange={(value) => {
              setScanResultFilter(value);
              resetPage();
            }}
            options={SCAN_RESULT_OPTIONS}
          />
          <FilterSelect
            label="Status"
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              resetPage();
            }}
            options={SCAN_STATUS_OPTIONS}
          />

          <FilterSelect
            label="Direction"
            value={directionFilter}
            onChange={(value) => {
              setDirectionFilter(value);
              resetPage();
            }}
            options={DIRECTION_OPTIONS}
          />
          <FilterSelect
            label="Action"
            value={actionFilter}
            onChange={(value) => {
              setActionFilter(value);
              resetPage();
            }}
            options={ACTION_FILTER_OPTIONS}
          />
        </div>

        <Table
          data={rows}
          columns={columns}
          showColumnSelector={false}
          max={PAGE_SIZE}
          pagination
          total={total}
          page={page}
          onPageChange={handlePageChange}
          externalPagination
          loading={loading}
          dataLoading={loading}
          emptyMessage="No file scan events yet — logs appear when tbpam-core scans SFTP transfers"
        />
      </div>
    </div>
  );
};

export default FileActivityLog;
