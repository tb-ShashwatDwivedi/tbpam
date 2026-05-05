import React, { useEffect, useState } from 'react'
import { Loader } from '@tb/cybersio-platform-shared'
import { TriangleAlert, SquareActivity, Users, UserCheck } from "lucide-react"
import { useDashboard } from '../../context/DashboardContext'

const RealTime = () => {
  const { realtimeData, loading } = useDashboard()

  if (loading || !realtimeData) {
    return <Loader />
  }

  const cards = [
    {
      label: "Online Sessions",
      value: realtimeData?.total_count_online_sessions ?? 0,
      color: "green",
      Icon: SquareActivity,
    },
    {
      label: "Online Users",
      value: realtimeData?.total_count_online_users ?? 0,
      color: "blue",
      Icon: Users,
    },
    {
      label: "User Data",
      value: realtimeData?.total_count_users ?? 0,
      color: "indigo",
      Icon: UserCheck,
    },
    {
      label: "Failed Sessions",
      value: realtimeData?.total_count_today_failed_sessions ?? 0,
      color: "red",
      Icon: TriangleAlert,
    },
  ]

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
      {cards.map(({ label, value, color, Icon }, idx) => (
        <div
          key={idx}
          className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/40 dark:to-indigo-900/40 p-6 rounded-lg shadow-sm border border-blue-300 dark:border-blue-800"
        >
          <div className="flex items-center justify-between">
            
            {/* Left section: label + value */}
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {label}
              </p>
              <div className="flex items-baseline mt-2">
                <p className="text-2xl font-semibold text-gray-800 dark:text-white">
                  {value}
                </p>
              </div>
            </div>
            
            {/* Right section: Icon with bg */}
            <div className={`p-3 rounded-lg bg-${color}-100 `}>
              <Icon className={`w-7 h-7 text-${color}-600 dark:text-${color}-300`} />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export default RealTime

