import React from 'react'
import {Loader, DoughnutChart} from '@tb/cybersio-platform-shared'


const LoginLogs = ({ donutData, donutLoading }) => {
  const logs = [
    {
      key: 'Successfull Login',
      doc_count: donutData?.total_count_user_login_success_logs
    },
    {
      key: 'Failed Login',
      doc_count: donutData?.total_count_user_login_logs - donutData?.total_count_user_login_success_logs
    }
  ]
  if (donutLoading) {
    return <Loader />
  }
  return (
      <DoughnutChart
        title='Login Logs'
        nested={false}
        data={logs}
        dataKey="doc_count"
      />
  )
}

export default LoginLogs