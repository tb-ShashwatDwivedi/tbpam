import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DebouncedSearchBox, Table } from '@tb/cybersio-platform-shared'
import { Download, RefreshCw } from 'lucide-react'
import { getApiData } from '../../../utils/api_new'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'
import { exportLogs, EXPORT_FORMATS } from '../../../utils/export_logs'
import { AnomalyStatsCards } from './AnomalyStatsCards'
import { AnomalyFilterChips } from './AnomalyFilterChips'
import { AnomalyTriageHeaderCells } from './AnomalyTriageHeaderCells'
import {
  ANOMALY_SEVERITY_FILTER_ALL,
  ANOMALY_STATUS_FILTER_ALL,
} from './anomalyTriageUtils'

const DAY_OPTIONS = [
  { value: '1d', label: 'Last 1 day' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
]

const AnomalyTriage = () => {
  const navigate = useNavigate()
  const [stats, setStats] = useState(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(ANOMALY_STATUS_FILTER_ALL)
  const [severityFilter, setSeverityFilter] = useState(ANOMALY_SEVERITY_FILTER_ALL)
  const [timeRange, setTimeRange] = useState('7d')
  const [exportFormat, setExportFormat] = useState(EXPORT_FORMATS.CSV)
  const [reloadKey, setReloadKey] = useState(0)

  const fetchStats = useCallback(async () => {
    setStatsLoading(true)
    try {
      const res = await getApiData(PAM_BACKEND_API.ANOMALY_STATS, { interval: timeRange })
      setStats(res?.data ?? null)
    } catch (err) {
      console.error('Anomaly stats error:', err)
      setStats(null)
    } finally {
      setStatsLoading(false)
    }
  }, [timeRange])

  useEffect(() => {
    fetchStats()
  }, [fetchStats, reloadKey])

  const refresh = () => setReloadKey((k) => k + 1)

  const tableExtraParams = useMemo(
    () => ({
      status: statusFilter === ANOMALY_STATUS_FILTER_ALL ? '' : statusFilter,
      severity: severityFilter === ANOMALY_SEVERITY_FILTER_ALL ? '' : severityFilter,
      interval: timeRange,
      sort: 'detected_at',
      order: 'desc',
    }),
    [statusFilter, severityFilter, timeRange]
  )

  const handleStatusFilterChange = (value) => {
    setStatusFilter(value)
    setReloadKey((k) => k + 1)
  }

  const handleSeverityFilterChange = (value) => {
    setSeverityFilter(value)
    setReloadKey((k) => k + 1)
  }

  const handleExport = () => {
    exportLogs(PAM_BACKEND_API.EXPORT_ANOMALIES, {
      interval: timeRange,
      format: exportFormat,
      status: statusFilter === ANOMALY_STATUS_FILTER_ALL ? '' : statusFilter,
      severity: severityFilter === ANOMALY_SEVERITY_FILTER_ALL ? '' : severityFilter,
      search: searchQuery,
      filenameBase: 'anomaly_detection',
    })
  }

  const columns = useMemo(
    () =>
      AnomalyTriageHeaderCells((row) => {
        if (row?.id) navigate(`/pam/anomalies/triage/${row.id}`)
      }),
    [navigate]
  )

  const totalAnomalies = stats?.by_status?.open ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Anomaly Detection
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Review, acknowledge, and resolve detected security anomalies
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={timeRange}
            onChange={(e) => {
              setTimeRange(e.target.value)
              setReloadKey((k) => k + 1)
            }}
            className="block w-36 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-slate-900 dark:text-gray-200"
            aria-label="Date range"
          >
            {DAY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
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
          <button
            type="button"
            onClick={handleExport}
            className="btn btn-secondary inline-flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
          <button
            type="button"
            onClick={refresh}
            className="btn btn-secondary inline-flex items-center gap-2"
            disabled={statsLoading}
          >
            <RefreshCw className={`h-4 w-4 ${statsLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <AnomalyStatsCards stats={stats} loading={statsLoading} />

      <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-col gap-3 p-4 sm:p-5 border-b border-gray-100 dark:border-slate-800">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {totalAnomalies != null
                ? `${totalAnomalies} open anomalies`
                : 'Loading...'}
            </p>
            <div className="w-full lg:w-72">
              <DebouncedSearchBox
                setSearchQuery={setSearchQuery}
                placeholder="Search anomalies..."
              />
            </div>
          </div>
          <AnomalyFilterChips
            severityFilter={severityFilter}
            statusFilter={statusFilter}
            onSeverityChange={handleSeverityFilterChange}
            onStatusChange={handleStatusFilterChange}
          />
        </div>

        <div className="px-2 sm:px-4 pb-2">
          <Table
            apiEndpoint={PAM_BACKEND_API.ANOMALIES_LIST}
            pagination={true}
            max={10}
            searchQuery={searchQuery}
            extraParams={tableExtraParams}
            refreshTrigger={reloadKey}
            columns={columns}
            showColumnSelector={false}
            emptyMessage="No anomalies found"
          />
        </div>
      </div>
    </div>
  )
}

export default AnomalyTriage
