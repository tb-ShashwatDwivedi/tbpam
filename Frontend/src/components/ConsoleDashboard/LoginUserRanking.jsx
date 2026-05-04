import React from 'react'
import { Table, Card, Loader } from '@tb/cybersio-platform-shared'
import { useDashboard } from '../../context/DashboardContext'

const LoginUserRankingHeaderCells = () => {
  return [
    { key: 'user', header: 'User', flex:1 },
    { key: 'total', header: 'Total', flex:1 },
    { key: 'last', header: 'Last', flex:1 } 
  ]
}

const LoginUserRanking = () => {
  const { loginUserRankingData, loading } = useDashboard()

  if (loading || !loginUserRankingData) {
    return <Loader />
  }
  return (
    <Table
      data={loginUserRankingData}
      showColumnSelector={false}
      max={5}
      pagination={false}
      columns={LoginUserRankingHeaderCells()}      
    />
  )
}

export default LoginUserRanking