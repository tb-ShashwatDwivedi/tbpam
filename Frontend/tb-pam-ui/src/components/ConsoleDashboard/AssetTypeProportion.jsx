import React from 'react'
import {Loader, DoughnutChart} from '@tb/cybersio-platform-shared'
import { useDashboard } from '../../context/DashboardContext'

const AssetTypeProportion = () => {
    const { assetTypeProportionData, loading } = useDashboard()

    return loading || !assetTypeProportionData ? <Loader /> : <DoughnutChart title="Asset Type Proportion" data={assetTypeProportionData} dataKey="doc_count"/>
}

export default AssetTypeProportion