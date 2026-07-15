import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { getApiData } from '../../../utils/api_new'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'
import { OverviewKpiCards } from './OverviewKpiCards'
import { SessionVolumeChart } from './SessionVolumeChart'
import { SeverityMixChart } from './SeverityMixChart'
import { DetectionCoverage } from './DetectionCoverage'
import { RecentAnomaliesPanel } from './RecentAnomaliesPanel'
import { SecurityPosturePanel } from './SecurityPosturePanel'

const SecurityDashboardOverview = () => {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const fetchOverview = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await getApiData(PAM_BACKEND_API.SECURITY_DASHBOARD_OVERVIEW)
      setData(res?.data ?? null)
    } catch (err) {
      console.error('Security dashboard overview error:', err)
      setData(null)
      setError('Failed to load dashboard overview. Please try again later.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchOverview()
  }, [fetchOverview, reloadKey])

  const kpis = data?.kpis || {}
  const charts = data?.charts || {}
  const recent = data?.recent_anomalies || []

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Security Overview
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Privileged access KPIs, anomaly mix, and recent detections
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="btn btn-secondary inline-flex items-center gap-2 self-start"
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      ) : null}

      <OverviewKpiCards kpis={kpis} loading={loading} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SessionVolumeChart
          sessions={charts.sessions_over_time}
          loading={loading}
        />
        <SeverityMixChart
          bySeverity={charts.anomalies_by_severity}
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DetectionCoverage
          byType={charts.anomalies_by_type}
          loading={loading}
        />
        <SecurityPosturePanel kpis={kpis} loading={loading} />
      </div>

      <RecentAnomaliesPanel anomalies={recent} loading={loading} />
    </div>
  )
}

export default SecurityDashboardOverview
