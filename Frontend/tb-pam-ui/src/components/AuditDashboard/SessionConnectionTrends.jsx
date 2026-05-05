import React from 'react'
import {Loader, AreaChartComp} from '@tb/cybersio-platform-shared'
import { useDashboard } from '../../context/DashboardContext'

const SessionConnectionTrends = () => {
  const { sessionConnectionTrendsData, loading } = useDashboard()

  return loading || !sessionConnectionTrendsData ? <Loader /> : <AreaChartComp title="Session Connection Trends" data={sessionConnectionTrendsData} xAxisDataKey='date' yAxisDataKey='count' areaChartDefault={false} />
}

export default SessionConnectionTrends