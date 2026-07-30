import React from 'react'
import { Loader } from '@tb/cybersio-platform-shared'
import { useDashboard } from '../../context/DashboardContext'

const formatDuration = (duration) => {
  if (!duration) return "0s"

  const parts = duration.split(":").map(Number)
  if (parts.length !== 3) return duration // fallback if unexpected format

  const [hours, minutes, seconds] = parts
  let result = []
  if (hours > 0) result.push(`${hours}h`)
  if (minutes > 0) result.push(`${minutes}m`)
  if (seconds > 0) result.push(`${seconds}s`)

  return result.join(" ") || "0s"
}

const RecentSessions = () => {
  const { recentSessionsData, loading } = useDashboard()


  return (
    loading || !recentSessionsData ? <Loader /> : (
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/40 dark:to-indigo-900/40 p-4 rounded-lg shadow-sm border border-blue-300 dark:border-blue-800">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Recent Sessions</h3>
        <div className="space-y-4">
          {recentSessionsData.map((session) => (
            <div key={session.id} className="flex items-center justify-between p-3 bg-gradient-to-r from-gray-50 to white dark:from-blue-900/40 dark:to-indigo-900/40 rounded-lg">
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${session.status === 'active' ? 'bg-green-500' :
                  session.status === 'closed' ? 'bg-gray-500' : 'bg-red-500'
                  }`} />
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">{session.userName}</p>
                  <p className="text-sm text-gray-800 dark:text-gray-100">{session.attributes?.["guac-email-address"] || '-'}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{session.protocol?.toUpperCase() || '-'}</p>
                <p className="text-xs text-gray-800 dark:text-gray-200">
                  {formatDuration(session.duration)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    ))
}

export default RecentSessions