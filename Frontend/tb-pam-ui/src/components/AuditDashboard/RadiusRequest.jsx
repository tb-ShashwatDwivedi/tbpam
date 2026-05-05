import React from 'react'
import { AreaChartComp } from '@tb/cybersio-platform-shared'
import { COLORS } from '../../constants/constants'

const __formatData = (data) => {
    const keys = data?.labels || []
    const values = data?.data || []
    
    return values.map((value, index) => {
        return {
            time: value[0]*1000,
            [keys[1]]: value[1].toFixed(2),
            [keys[2]]: value[2].toFixed(2),
            [keys[3]]: value[3].toFixed(2)
        }
    })
}

const RadiusRequest = ({ data }) => {

    const formattedData = __formatData(data)
    formattedData.reverse()
    return (
        <AreaChartComp 
            title="Radius Request (Packets/s)" 
            data={formattedData} 
            xAxisDataKey="time" 
            yAxisDataKey="radius_request" 
            colors={COLORS} 
            timetype="time"
        />
  )
}

export default RadiusRequest