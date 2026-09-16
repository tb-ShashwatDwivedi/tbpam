import { useCallback, useEffect, useMemo, useState } from 'react';
import { Table, Loader } from '@tb/cybersio-platform-shared';
import { FileArchive, LockOpen, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { FileActivityLogHeaderCells } from './FileActivityLogHeaderCells';
import {
  ACTION_FILTER_OPTIONS,
  DIRECTION_OPTIONS,
  SCAN_RESULT_OPTIONS,
} from './fileActivityLogConstants';

const PAGE_SIZE = 10;

const resolvePageNumber = (arg1, arg2) => {
  if (typeof arg2 === 'number' && !Number.isNaN(arg2)) return arg2;
  if (typeof arg1 === 'number' && !Number.isNaN(arg1)) return arg1;
  if (arg1 && typeof arg1 === 'object' && typeof arg1.selected === 'number') {
    return arg1.selected;
  }
  return 0;
};

const StatCard = ({ icon: Icon, value, label, iconWrapClass, iconClass }) => (
  <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/50">
    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${iconWrapClass}`}>
      <Icon className={`h-5 w-5 ${iconClass}`} />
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

const FileActivityLog = () => {
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({ quarantined: 0, pendingReview: 0, allowed: 0, blocked: 0 });
  const [loading, setLoading] = useState(true);
  const [scanResultFilter, setScanResultFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (scanResultFilter) params.scanResult = scanResultFilter;
      if (directionFilter) params.direction = directionFilter;
      if (actionFilter) params.action = actionFilter;

      const [eventsRes, statsRes] = await Promise.all([
        getApiData(PAM_BACKEND_API.FILE_SCAN_EVENTS(page + 1, PAGE_SIZE, params)),
        getApiData(PAM_BACKEND_API.FILE_SCAN_EVENT_STATS),
      ]);

      setRows(Array.isArray(eventsRes?.data) ? eventsRes.data : []);
      setTotal(eventsRes?.pagination?.total ?? 0);
      setStats(statsRes?.data || { quarantined: 0, pendingReview: 0, allowed: 0, blocked: 0 });
    } catch (err) {
      console.error('Fetch file scan events failed:', err);
      toast.error(err?.response?.data?.message || 'Failed to load file activity log');
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, scanResultFilter, directionFilter, actionFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  const resetPage = () => setPage(0);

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
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">File Activity Log</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          SFTP file scans from tbpam-core — malicious, quarantined, pending review, and allowed
          transfers
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={FileArchive}
          value={stats.quarantined ?? 0}
          label="Quarantined / Malicious"
          iconWrapClass="bg-amber-50 dark:bg-amber-500/10"
          iconClass="text-amber-600 dark:text-amber-400"
        />
        <StatCard
          icon={ShieldAlert}
          value={stats.pendingReview ?? 0}
          label="Pending Review"
          iconWrapClass="bg-blue-50 dark:bg-blue-500/10"
          iconClass="text-blue-600 dark:text-blue-400"
        />
        <StatCard
          icon={LockOpen}
          value={stats.allowed ?? 0}
          label="Allowed (Clean)"
          iconWrapClass="bg-emerald-50 dark:bg-emerald-500/10"
          iconClass="text-emerald-600 dark:text-emerald-400"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/50">
        {/* Search bar disabled for now
        <DebouncedSearchBox placeholder="Search file name, user, session ID..." />
        */}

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
          emptyMessage="No file scan events yet — logs appear when tbpam-core scans SFTP transfers"
        />
      </div>
    </div>
  );
};

export default FileActivityLog;
