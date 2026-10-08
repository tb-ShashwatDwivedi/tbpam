import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Table, Loader, DebouncedSearchBox } from '@tb/cybersio-platform-shared';
import { RefreshCw, Monitor, FileDown } from 'lucide-react';
import toast from 'react-hot-toast';
import { exportLogs, EXPORT_FORMATS } from '../../utils/export_logs';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { getApiData } from '../../utils/api_new';
import { outcomeLabel } from './directAccessOutcome';
import { formatDirectAccessEventTime } from './directAccessFormatTime';
import { DirectAccessWindowsHeaderCells } from './DirectAccessWindowsHeaderCells';
import { resolvePageNumber } from './directAccessTableUtils';
import EventLogDetailModal from './EventLogDetailModal';
import { useEventDetail } from './useEventDetail';
import LinuxAssetFilter from './LinuxAssetFilter';
import { useWindowsActivityList } from './useWindowsActivityList';
import { useRdpAssetPicker } from './useRdpAssetPicker';
import { useDirectAccessCollect } from './useDirectAccessCollect';

const OUTCOME_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'pam_brokered', label: 'PAM access' },
  { value: 'direct_access', label: 'Direct access' },
  { value: 'suspicious', label: 'Suspicious' },
  { value: 'failed', label: 'Failed' },
];

const INTERVAL_OPTIONS = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

const DirectAccessWindowsActivity = () => {
  const [page, setPage] = useState(0);
  const [sourceIpQuery, setSourceIpQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [intervalDays, setIntervalDays] = useState('7d');
  const [connectionId, setConnectionId] = useState('');
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportFormat, setExportFormat] = useState(EXPORT_FORMATS.CSV);
  const [config, setConfig] = useState(null);
  const connectionIdRef = useRef('');

  const { detailEvent, detailLoading, openEventDetail, closeEventDetail } = useEventDetail();

  const {
    rows,
    total,
    loading,
    refreshing,
    pageSize,
    reload,
  } = useWindowsActivityList({
    page,
    outcomeFilter,
    intervalDays,
    sourceIpQuery,
    connectionId,
  });

  const {
    assets,
    assetCount,
    loading: assetsLoading,
    error: assetsError,
    query: assetQuery,
    setQuery: setAssetQuery,
  } = useRdpAssetPicker();

  // WinRM off means no scheduled Windows pull at all — say so instead of showing an empty table.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getApiData(PAM_BACKEND_API.DIRECT_ACCESS_CONFIG, {}, { timeoutMs: 15000 });
        if (!cancelled) setConfig(res?.data || null);
      } catch {
        /* leave config null; the table still works */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const afterCollect = useCallback(
    () => reloadRef.current({ connectionId: connectionIdRef.current || undefined }),
    [],
  );
  const { collecting, runCollect, cancelCollect } = useDirectAccessCollect({
    onAfterCollect: afterCollect,
    sourceOs: 'windows',
  });

  const applyAsset = useCallback((asset) => {
    const id = asset?.connection_id ? String(asset.connection_id) : '';
    connectionIdRef.current = id;
    setSelectedAsset(asset || null);
    setConnectionId(id);
    setPage(0);
    if (id) runCollect(id);
  }, [runCollect]);

  useEffect(() => () => cancelCollect(), [cancelCollect]);

  const handlePageChange = useCallback((...args) => {
    setPage(resolvePageNumber(...args));
  }, []);

  // Exports whatever range/filters are currently selected — including the days dropdown —
  // rather than the page the table happens to be showing.
  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      await exportLogs(
        PAM_BACKEND_API.DIRECT_ACCESS_EVENTS(1, 2000, {
          outcome: outcomeFilter,
          interval: intervalDays,
          sourceIp: sourceIpQuery.trim().length >= 2 ? sourceIpQuery.trim() : undefined,
          connectionId: connectionIdRef.current || undefined,
          sourceOs: 'windows',
        }),
        {
          interval: intervalDays,
          format: exportFormat,
          filenameBase: 'windows_activity',
          transformRow: (row) => ({
            event_time: formatDirectAccessEventTime(row),
            outcome: outcomeLabel(row.correlation_outcome),
            asset: row.connection_name || row.hostname || '',
            os_user: row.username || '',
            source_ip: row.source_client_ip || '',
            logon_type: row.auth_method || '',
            message: row.message || '',
          }),
        },
      );
    } catch {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  }, [outcomeFilter, intervalDays, sourceIpQuery, exportFormat]);

  const columns = useMemo(
    () => DirectAccessWindowsHeaderCells(openEventDetail),
    [openEventDetail],
  );

  const windowsOff = config ? config.windowsEnabled === false : false;

  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <Monitor className="w-6 h-6 text-sky-500" />
            Windows activity
            {refreshing && (
              <span className="inline-flex items-center gap-1 text-xs font-normal text-sky-600 dark:text-sky-400">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Updating…
              </span>
            )}
            {collecting && (
              <span className="inline-flex items-center gap-1 text-xs font-normal text-amber-600 dark:text-amber-400">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                {connectionId ? 'Fetching this asset…' : 'Fetching all assets…'}
              </span>
            )}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Refresh pulls Security logons (4624 / 4625) from the host over WinRM, then reloads this
            table. PAM access is a logon from the PAM server. A logon from another IP is Direct access.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            className="btn btn-secondary text-sm inline-flex items-center gap-1"
            disabled={loading || collecting || exporting}
            onClick={() => runCollect(connectionIdRef.current || undefined)}
          >
            <RefreshCw className={`w-4 h-4 ${(refreshing || collecting) ? 'animate-spin' : ''}`} />
            {collecting ? 'Refreshing…' : 'Refresh list'}
          </button>
        </div>
      </div>

      {windowsOff && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
          Scheduled Windows collection is off. Set <code>DIRECT_ACCESS_WINDOWS_ENABLED=true</code> on
          the backend to collect on a timer. <strong>Refresh list</strong> still works for a single asset.
        </div>
      )}

      {collecting && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
          {connectionId
            ? `Fetching Security logons for ${selectedAsset?.connection_name || 'this asset'} over WinRM. This usually finishes within a minute. Stored rows stay visible and update when the pull completes.`
            : 'Fetching Security logons from every Windows asset over WinRM. With a lot of hosts this takes several minutes. Stored events stay on screen and update when the pull finishes.'}
        </div>
      )}

      {assetsError && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-700 dark:bg-red-950/40 dark:text-red-100">
          Could not load Windows assets: {assetsError}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/50">
        <div className="flex flex-wrap gap-3 items-end border-b border-slate-200 p-4 dark:border-slate-700">
          <LinuxAssetFilter
            assets={assets}
            assetCount={assetCount}
            loading={assetsLoading}
            error={assetsError}
            query={assetQuery}
            onQueryChange={setAssetQuery}
            connectionId={connectionId}
            selectedAsset={selectedAsset}
            onConnectionIdChange={() => {}}
            onSelectAsset={applyAsset}
            allLabel="All Windows assets"
          />
          <div className="min-w-[200px] flex-1">
            <label className="block text-xs text-slate-500 mb-1">Source IP</label>
            <DebouncedSearchBox
              setSearchQuery={(v) => { setSourceIpQuery(v); setPage(0); }}
              placeholder="Client IP, e.g. 10.0.12.44 (2+ chars)…"
            />
          </div>
          <select
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={outcomeFilter}
            onChange={(e) => { setOutcomeFilter(e.target.value); setPage(0); }}
          >
            {OUTCOME_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={intervalDays}
            onChange={(e) => { setIntervalDays(e.target.value); setPage(0); }}
            aria-label="Time range"
          >
            {INTERVAL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <select
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value)}
              aria-label="Export format"
            >
              <option value={EXPORT_FORMATS.CSV}>CSV</option>
              <option value={EXPORT_FORMATS.PDF}>PDF</option>
            </select>
            <button
              type="button"
              className="btn btn-secondary text-sm inline-flex items-center gap-1"
              disabled={loading || collecting || exporting || total === 0}
              onClick={handleExport}
              title={`Export the currently selected ${intervalDays === '7d' ? '7' : '30'}-day range`}
            >
              <FileDown className="w-4 h-4" />
              {exporting ? 'Exporting…' : 'Export'}
            </button>
          </div>
        </div>
        {loading && rows.length === 0 ? (
          <div className="flex min-h-[200px] items-center justify-center p-8">
            <Loader />
          </div>
        ) : (
          <Table
            data={rows}
            columns={columns}
            showColumnSelector={false}
            max={pageSize}
            pagination
            total={total}
            page={page}
            onPageChange={handlePageChange}
            externalPagination
            loading={loading && rows.length === 0}
            dataLoading={loading && rows.length === 0}
            emptyMessage={assetCount === 0
              ? 'No Windows (RDP) assets found in Guacamole. Add an RDP connection, then refresh.'
              : connectionId
                ? 'No stored events for this asset yet. Refresh list pulls Security logons from the host.'
                : 'No events in this range. Refresh list pulls Security logons from Windows hosts.'}
          />
        )}
      </div>

      <EventLogDetailModal
        event={detailEvent}
        loading={detailLoading}
        onClose={closeEventDetail}
      />
    </div>
  );
};

export default DirectAccessWindowsActivity;