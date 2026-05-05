import React from 'react'
import { AreaChartComp } from '@tb/cybersio-platform-shared'
import { COLORS } from '../../constants/constants'

const __formatData = (data) => {
  const keys = data?.labels || []
  const values = data?.data || []

  const formattedData = values.map((value, index) => {
     return {
      time: value[0]*1000,
      [keys[1]]: value[1].toFixed(2),
      [keys[2]]: value[2].toFixed(2),
      total_space: (value[1] + value[2]).toFixed(2),
     }
  })
  return formattedData.reverse()
}

const DiskSpaceUsage = ({ data }) => {
 
  const formattedData = __formatData(data)
  
  return (
    <AreaChartComp 
      title="Disk Space Usage (GB)" 
      data={formattedData} 
      xAxisDataKey="time"
      yAxisDataKey="used" 
      colors={COLORS} 
      timetype="time"
    />
  )
}

export default DiskSpaceUsage