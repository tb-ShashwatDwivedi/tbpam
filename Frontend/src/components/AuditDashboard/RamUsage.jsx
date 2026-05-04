import React from 'react'
import { AreaChartComp } from '@tb/cybersio-platform-shared'
import { COLORS } from '../../constants/constants'

const RamUsage = ({ data }) => {
    const __formatData = (data) => {
        const keys = data?.labels || []
    const values = data?.data || []
    return values.map((value, index) => {
        return {
            time: value[0]*1000,
            [keys[1]]: Number((value[1] / 1024).toFixed(2)),
            [keys[2]]: Number((value[2] / 1024).toFixed(2)),
            [keys[3]]: Number((value[3] / 1024).toFixed(2)),
            [keys[4]]: Number((value[4] / 1024).toFixed(2))
        }
    })
}
    const formattedData = __formatData(data)
    formattedData.reverse()
    return (
        <AreaChartComp title="Ram Usage (GB)" data={formattedData} xAxisDataKey="time" yAxisDataKey="free" colors={COLORS} timetype="time" />
    )
}

export default RamUsage