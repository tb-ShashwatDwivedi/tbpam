import React from 'react'
import { AreaChartComp } from '@tb/cybersio-platform-shared'
import { COLORS } from '../../constants/constants'

const __formatData = (data) => {
    const keys = data?.labels || []
    const values = data?.data || []
    return values.map((value, index) => {
        return {
            time: value[0]*1000,
            DiskWrite: Math.abs(value[1]).toFixed(2),
            DiskRead: Math.abs(value[2]).toFixed(2)
        }
    })
}

const SystemIOUsage = ({ data }) => {

    const formattedData = __formatData(data)
    formattedData.reverse()
    return (
        <AreaChartComp 
            title="System IO Usage (kb/s)" 
            data={formattedData} 
            xAxisDataKey="time" 
            yAxisDataKey="DiskWrite" 
            colors={COLORS} 
            timetype="time"
        />
  )
}

export default SystemIOUsage