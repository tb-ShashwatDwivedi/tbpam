import { useCallback, useEffect, useMemo, useState } from 'react';
import { Table, Loader, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { DirectAccessFindingsHeaderCells } from './DirectAccessFindingsHeaderCells';
import { resolvePageNumber } from './directAccessTableUtils';

const PAGE_SIZE = 10;

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'false_positive', label: 'False positive' },
];

const INTERVAL_OPTIONS = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
];

const DirectAccessFindings = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [interval, setInterval] = useState('7d');

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const res = await getApiData(
        PAM_BACKEND_API.DIRECT_ACCESS_FINDINGS(page + 1, PAGE_SIZE, {
          status: statusFilter,
          interval,
          search: searchQuery.trim() || undefined,
        }),
      );
      setRows(Array.isArray(res?.data) ? res.data.filter(Boolean) : []);
      const pag = res?.pagination;
      setTotal(pag?.total ?? pag?.totalRecords ?? 0);
    } catch (err) {
      if (!silent) {
        toast.error(err?.response?.data?.message || 'Failed to load direct access findings');
        setRows([]);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, statusFilter, interval, searchQuery]);

  useEffect(() => {
    fetchData();
    const timer = window.setInterval(() => fetchData({ silent: true }), 60000);
    return () => window.clearInterval(timer);
  }, [fetchData]);

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  const columns = useMemo(() => DirectAccessFindingsHeaderCells(), []);

  if (loading && rows.length === 0) {
    return (
      <div className="flex min-h-[240px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <ShieldAlert className="w-6 h-6 text-amber-500" />
            Direct Access Findings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Logins on assets that did not match a tbPAM-brokered session (read-only list).
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary shrink-0"
          onClick={() => fetchData()}
          disabled={loading}
        >
          <RefreshCw className={`mr-1 inline h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/50">
        <div className="flex flex-wrap gap-3 items-end border-b border-slate-200 p-4 dark:border-slate-700">
          <div className="min-w-[200px] flex-1">
            <DebouncedSearchBox
              setSearchQuery={(v) => { setSearchQuery(v); setPage(0); }}
              placeholder="Search host, user, reason…"
            />
          </div>
          <select
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={interval}
            onChange={(e) => { setInterval(e.target.value); setPage(0); }}
          >
            {INTERVAL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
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
          emptyMessage="No direct access findings in this range"
        />
      </div>
    </div>
  );
};

export default DirectAccessFindings;
