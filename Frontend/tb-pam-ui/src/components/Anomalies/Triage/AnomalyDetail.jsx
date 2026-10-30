import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Activity, Check, CheckCircle, X, Zap } from 'lucide-react'
import { Loader } from '@tb/cybersio-platform-shared'
import toast from 'react-hot-toast'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'

import {
  DETECTION_METHOD_BY_TYPE,
  formatActionLabel,
  formatAnomalyType,
  formatDetectedAt,
  formatSeverityLabel,
  formatStatusLabel,
  formatTimeAgo,
  severityBadgeClass,
  statusBadgeClass,
} from './anomalyTriageUtils'
import { patchApiData,getApiData } from '../../../utils/api_new'

const DetailSection = ({ label, children }) => (
  <div className="mb-6">
    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
      {label}
    </p>
    {children}
  </div>
)

const MetadataCard = ({ label, value }) => (
  <div className="rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 px-4 py-3">
    <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">{label}</p>
    <p className="text-lg font-semibold text-gray-900 dark:text-white">{value ?? '—'}</p>
  </div>
)

const ContextRow = ({ label, value }) => (
  <div className="flex items-start justify-between gap-4 py-3 border-b border-gray-100 dark:border-slate-700 last:border-b-0">
    <span className="text-sm text-gray-500 dark:text-gray-400">{label}</span>
    <span className="text-sm font-medium text-gray-900 dark:text-white text-right break-all">
      {value ?? '—'}
    </span>
  </div>
)

const ActionButton = ({ active, onClick, icon: Icon, label, disabled }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`w-full flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
      active
        ? 'bg-blue-600 text-white'
        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800'
    }`}
  >
    <Icon size={16} />
    {label}
  </button>
)

const AnomalyDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const [anomaly, setAnomaly] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const fetchAnomaly = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const res = await getApiData(PAM_BACKEND_API.ANOMALY_BY_ID(id))
      setAnomaly(res?.data ?? null)
    } catch (err) {
      console.error('Anomaly detail error:', err)
      setAnomaly(null)
      setError(
        err?.response?.data?.message || 'Failed to load anomaly details. Please try again later.'
      )
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchAnomaly()
  }, [fetchAnomaly])

  const updateStatus = async (status) => {
    if (!id || actionLoading) return
    setActionLoading(true)
    try {
      const res = await patchApiData(PAM_BACKEND_API.ANOMALY_BY_ID(id), { status })
      toast.success(res?.message || 'Anomaly status updated successfully')
      await fetchAnomaly()
    } catch (err) {
      console.error('Anomaly status update error:', err)
      toast.error(
        err?.response?.data?.message || 'Failed to update anomaly status. Please try again later.'
      )
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader />
      </div>
    )
  }

  if (error || !anomaly) {
    return (
      <div>
        <button
          type="button"
          onClick={() => navigate('/pam/anomalies/triage')}
          className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white mb-6"
        >
          <ArrowLeft size={16} />
          Back to anomalies
        </button>
        <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-6 text-sm text-red-700 dark:text-red-300">
          {error || 'Anomaly not found.'}
        </div>
      </div>
    )
  }

  const metadata = anomaly.metadata || {}
  // Volume anomalies aggregate sessions per user; connection_id is not meaningful.
  const showConnectionId = anomaly.type !== 'unusual_session_volume'

  return (
    <div>
      <button
        type="button"
        onClick={() => navigate('/pam/anomalies/triage')}
        className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white mb-6"
      >
        <ArrowLeft size={16} />
        Back to anomalies
      </button>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                {formatAnomalyType(anomaly.type)}
              </h1>
              <span
                className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize ${severityBadgeClass(anomaly.severity)}`}
              >
                {formatSeverityLabel(anomaly.severity)}
              </span>
              <span
                className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize ${statusBadgeClass(anomaly.status)}`}
              >
                {formatStatusLabel(anomaly.status)}
              </span>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Detected {formatTimeAgo(anomaly.detected_at)} · {formatDetectedAt(anomaly.detected_at)}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <DetailSection label="Description">
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                {anomaly.description || '—'}
              </p>
            </DetailSection>

            <DetailSection label="Detection method">
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                {DETECTION_METHOD_BY_TYPE[anomaly.type] || 'Rule-based detection against configured thresholds.'}
              </p>
            </DetailSection>

            <DetailSection label="Observed event">
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                {anomaly.description || '—'}
              </p>
            </DetailSection>

            <DetailSection label="Detection metadata">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <MetadataCard label="Threshold" value={metadata.threshold} />
                <MetadataCard label="Observed" value={metadata.observed} />
                <MetadataCard label="Window (min)" value={metadata.time_window_minutes} />
                {showConnectionId ? (
                  <MetadataCard
                    label="Connection ID"
                    value={metadata.connection_id ?? anomaly.connection_id}
                  />
                ) : null}
              </div>
            </DetailSection>

            <DetailSection label="Recommended action">
              <div className="rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 px-4 py-3">
                <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                  {anomaly.recommended_action || '—'}
                </p>
              </div>
            </DetailSection>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center gap-2 mb-1">
              <Zap size={16} className="text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">Take Action</h2>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">Triage this anomaly</p>

            <div className="space-y-1">
              {/* {anomaly.status === 'action_taken' && (
                <ActionButton
                  active
                  icon={CheckCircle}
                  label="Action already taken"
                  disabled
                />
              )} */}

              <ActionButton
                active={anomaly.status === 'acknowledged'}
                icon={Check}
                label="Acknowledge"
                disabled={actionLoading || anomaly.status === 'acknowledged'}
                onClick={() => updateStatus('acknowledged')}
              />
              <ActionButton
                active={anomaly.status === 'resolved'}
                icon={CheckCircle}
                label="Mark resolved"
                disabled={actionLoading || anomaly.status === 'resolved'}
                onClick={() => updateStatus('resolved')}
              />
              <ActionButton
                active={anomaly.status === 'open'}
                icon={X}
                label="Reopen"
                disabled={actionLoading || anomaly.status === 'open'}
                onClick={() => updateStatus('open')}
              />
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center gap-2 mb-1">
              <Activity size={16} className="text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">Context</h2>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Related entities</p>

            <ContextRow
              label="Privileged user"
              value={anomaly.username ? anomaly.username : '—'}
            />
            <ContextRow label="User ID" value={anomaly.user_id} />
            <ContextRow label="Session" value={anomaly.session_id} />
            {showConnectionId ? (
              <ContextRow label="Connection ID" value={anomaly.connection_id} />
            ) : null}
            <ContextRow label="Auto action" value={formatActionLabel(anomaly.action_taken)} />
            <ContextRow label="Resolved at" value={anomaly.resolved_at ? formatDetectedAt(anomaly.resolved_at) : '—'} />
            <ContextRow label="Fingerprint" value={anomaly.fingerprint} />
          </div>
        </div>
      </div>
    </div>
  )
}

export default AnomalyDetail
