import { useCallback, useEffect, useMemo, useState } from 'react'
import { DebouncedSearchBox, Table } from '@tb/cybersio-platform-shared'
import { RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { getApiData, patchApiData } from '../../../utils/api_new'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'
import ConfirmDialog from '../../../utils/delete_table_item'
import { SessionStatsCards } from './SessionStatsCards'
import { ActiveSessionsHeaderCells } from './ActiveSessionsHeaderCells'
import { SessionFilterChips } from './SessionFilterChips'
import { SESSION_STATUS_FILTER_ALL } from './sessionUtils'

const ActiveSessions = () => {
  const [stats, setStats] = useState(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(SESSION_STATUS_FILTER_ALL)
  const [reloadKey, setReloadKey] = useState(0)
  const [terminateOpen, setTerminateOpen] = useState(false)
  const [pendingSession, setPendingSession] = useState(null)
  const [terminateLoading, setTerminateLoading] = useState(false)

  const fetchStats = useCallback(async () => {
    setStatsLoading(true)
    try {
      const res = await getApiData(PAM_BACKEND_API.SECURITY_SESSION_STATS)
      setStats(res?.data ?? null)
    } catch (err) {
      console.error('Session stats error:', err)
      setStats(null)
    } finally {
      setStatsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStats()
  }, [fetchStats, reloadKey])

  const refresh = () => setReloadKey((k) => k + 1)

  const tableExtraParams = useMemo(
    () => ({
      status: statusFilter === SESSION_STATUS_FILTER_ALL ? '' : statusFilter,
    }),
    [statusFilter]
  )

  const handleStatusFilterChange = (value) => {
    setStatusFilter(value)
    setReloadKey((k) => k + 1)
  }

  const riskThreshold = stats?.high_risk_threshold ?? 50

  const columns = useMemo(
    () =>
      ActiveSessionsHeaderCells((row) => {
        setPendingSession(row)
        setTerminateOpen(true)
      }, riskThreshold),
    [riskThreshold]
  )

  const handleConfirmTerminate = async () => {
    if (!pendingSession?.id) return
    setTerminateLoading(true)
    try {
      const payload = [{ op: 'remove', path: `/${pendingSession.id}` }]
      const res = await patchApiData(PAM_BACKEND_API.DELETE_CONNECTION, payload)
      if (res?.status === 200) {
        toast.success(res?.message || 'Session terminated successfully')
        setTerminateOpen(false)
        setPendingSession(null)
        refresh()
      } else {
        toast.error(res?.message || 'Could not terminate session')
      }
    } catch (err) {
      console.error('Terminate session error:', err)
      toast.error(
        err?.response?.data?.message || 'Could not terminate session. Please try again later.'
      )
    } finally {
      setTerminateLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Live Active Sessions
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Real-time session monitoring across all jump servers
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="btn btn-secondary inline-flex items-center gap-2 self-start"
          disabled={statsLoading}
        >
          <RefreshCw className={`h-4 w-4 ${statsLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <SessionStatsCards stats={stats} loading={statsLoading} />

      <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-row gap-3 p-4 sm:p-5 border-b border-gray-100 dark:border-slate-800">
          <div className="flex flex-row sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="w-full sm:max-w-xs">
              <DebouncedSearchBox
                setSearchQuery={setSearchQuery}
                placeholder="Search user, server, IP..."
              />
            </div>
          </div>
          <SessionFilterChips
            statusFilter={statusFilter}
            onStatusChange={handleStatusFilterChange}
          />
        </div>

        <div className="px-2 sm:px-4 pb-2">
          <Table
            apiEndpoint={PAM_BACKEND_API.SECURITY_SESSIONS_LIST}
            pagination={true}
            max={10}
            searchQuery={searchQuery}
            extraParams={tableExtraParams}
            refreshTrigger={reloadKey}
            columns={columns}
            showColumnSelector={false}
            emptyMessage="No active sessions found"
          />
        </div>
      </div>

      <ConfirmDialog
        open={terminateOpen}
        title="Terminate Session"
        message={
          pendingSession
            ? `Terminate the active session for ${pendingSession.username} on ${pendingSession.server_name}? This action cannot be undone.`
            : 'Terminate this session?'
        }
        onConfirm={handleConfirmTerminate}
        onCancel={() => {
          if (terminateLoading) return
          setTerminateOpen(false)
          setPendingSession(null)
        }}
      />
    </div>
  )
}

export default ActiveSessions
