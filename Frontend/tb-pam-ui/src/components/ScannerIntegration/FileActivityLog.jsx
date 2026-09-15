import { useCallback, useMemo, useState } from 'react';
import { Table, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { FileArchive, LockOpen, Trash2, SlidersHorizontal } from 'lucide-react';
import { FileActivityLogHeaderCells } from './FileActivityLogHeaderCells';
import {
  ACTION_FILTER_OPTIONS,
  DIRECTION_OPTIONS,
  FILE_ACTIVITY_STATS,
  MOCK_FILE_ACTIVITY_LOGS,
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
  const [searchQuery, setSearchQuery] = useState('');
  const [scanResultFilter, setScanResultFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(0);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return MOCK_FILE_ACTIVITY_LOGS.filter((row) => {
      if (scanResultFilter && row.scanResult !== scanResultFilter) return false;
      if (directionFilter && row.direction !== directionFilter) return false;
      if (actionFilter && row.action !== actionFilter) return false;

      if (!q) return true;

      return [
        row.fileName,
        row.user,
        row.sessionId,
        row.hash,
        row.scanner,
        row.source,
        row.destination,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [searchQuery, scanResultFilter, directionFilter, actionFilter]);

  const paginatedRows = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, page]);

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  const resetPage = () => setPage(0);

  const columns = useMemo(() => FileActivityLogHeaderCells(), []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">File Activity Log</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Track scanned files, scan results, and enforcement actions across sessions
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={FileArchive}
          value={FILE_ACTIVITY_STATS.quarantined}
          label="Quarantined"
          iconWrapClass="bg-amber-50 dark:bg-amber-500/10"
          iconClass="text-amber-600 dark:text-amber-400"
        />
        <StatCard
          icon={LockOpen}
          value={FILE_ACTIVITY_STATS.released}
          label="Released"
          iconWrapClass="bg-emerald-50 dark:bg-emerald-500/10"
          iconClass="text-emerald-600 dark:text-emerald-400"
        />
        <StatCard
          icon={Trash2}
          value={FILE_ACTIVITY_STATS.deleted}
          label="Deleted"
          iconWrapClass="bg-slate-100 dark:bg-slate-800"
          iconClass="text-slate-600 dark:text-slate-400"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/50">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 dark:border-slate-700 lg:flex-row lg:items-end lg:justify-between">
          <div className="w-full lg:max-w-xl">
            <DebouncedSearchBox
              setSearchQuery={(value) => {
                setSearchQuery(value);
                resetPage();
              }}
              placeholder="Search file name, user, session ID, or hash..."
            />
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters
          </button>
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
          data={paginatedRows}
          columns={columns}
          showColumnSelector={false}
          max={PAGE_SIZE}
          pagination
          total={filteredRows.length}
          page={page}
          onPageChange={handlePageChange}
          externalPagination
          emptyMessage="No file activity found"
        />
      </div>
    </div>
  );
};

export default FileActivityLog;
