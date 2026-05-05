import React from 'react'
import { Table, Loader, Card } from '@tb/cybersio-platform-shared'
import { useDashboard } from '../../context/DashboardContext'

const LoginAssetRankingHeaderCells = () => [
  { key: 'asset', header: 'Asset', flex: 1 },
  { key: 'total', header: 'Total', flex: 1 },
  { key: 'last', header: 'Last', flex: 1 },
]  

const LoginAssetRanking = () => {
  const { loginAssetRankingData, loading } = useDashboard()

  if (loading || !loginAssetRankingData) return <Loader />

  return (
      <Table
        data={loginAssetRankingData}
        columns={LoginAssetRankingHeaderCells()}
        showColumnSelector={false}
        max={5}
        pagination={false}
        className="w-full"
      />
  )
}

export default LoginAssetRanking
