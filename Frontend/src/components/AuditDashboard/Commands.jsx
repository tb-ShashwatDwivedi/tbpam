import React from 'react'
import {Loader, DoughnutChart} from '@tb/cybersio-platform-shared'
const Commands = ({ donutData, donutLoading }) => {

  const logs = [
    {
      key: 'Total Commands',
      doc_count: donutData.total_count_commands
    },
    {
      key: 'Dangerous Commands',
      doc_count: donutData.total_count_commands_danger
    }
  ]
  
  if (donutLoading) {
    return <Loader />
  }
  return (
      <DoughnutChart
        title='Commands'
        nested={false}
        data={logs}
        dataKey="doc_count"
      />
  )
}

export default Commands