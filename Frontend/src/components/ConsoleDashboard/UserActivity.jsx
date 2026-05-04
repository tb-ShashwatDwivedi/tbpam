import React from 'react'
import { Loader, AreaChartComp } from '@tb/cybersio-platform-shared'
import { useDashboard } from '../../context/DashboardContext'

const UserActivity = () => {
    const { usersAssetActivityData, loading } = useDashboard()
    
    if (loading || !usersAssetActivityData) {
        return <Loader />
    }
    return (
        <AreaChartComp data={usersAssetActivityData} areaChartDefault={false} xAxisDataKey="date" dataKey="login" title="User Activity" />
    )
}

export default UserActivity