import React from 'react'
import { AreaChartComp } from '@tb/cybersio-platform-shared'
import { COLORS } from '../../constants/constants'

const __formatData = (data) => {
    const keys = data?.labels || []
    const values = data?.data || []

    return values.map((value, index) => {
        return {
            time: value[0]*1000,
            Total: (value[6] + value[7]).toFixed(2),
            User: value[6].toFixed(2),
            System: value[7].toFixed(2),
        }
    })
}
const CpuUsage = ({ data }) => {

    const formattedData = __formatData(data)
    formattedData.reverse()
  return (
    <AreaChartComp title="Cpu Usage (%)" data={formattedData} xAxisDataKey="time" yAxisDataKey="guest_nice" colors={COLORS} timetype="time"/>
  )
}

export default CpuUsage