import React, { useState, useEffect } from 'react'
import { DoughnutChart, FormSelect, Loader } from '@tb/cybersio-platform-shared'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import { getApiData } from '../../utils/api_new'

const AuditLogsStatus = () => {

    const [loading, setLoading] = useState(false)
    const [auditLogsStatusData, setAuditLogsStatusData] = useState([])
    const [timeframe, setTimeframe] = useState('7d')
    const [timeframeOptions, setTimeframeOptions] = useState([
        { label: '1 Hour', value: '1h' },
        { label: '2 Hours', value: '2h' },
        { label: '4 Hours', value: '4h' },
        { label: '8 Hours', value: '8h' },
        { label: '12 Hours', value: '12h' },
        { label: '1 Day', value: '1d' },
        { label: '3 Days', value: '3d' },
        { label: '5 Days', value: '5d' },
        { label: '7 Days', value: '7d' },
    ])

    useEffect(() => {
        const fetchAuditLogsStatusData = async () => {
        try {
            setLoading(true)
            const response = await getApiData(PAM_BACKEND_API.AUDIT_LOGS_STATUS, { hours: timeframe })

            setAuditLogsStatusData(response?.data?.map(item => ({
                key: item?.auth_status,
                doc_count: parseInt(item?.total_count)
            })))
        } catch (error) {
            console.log("-------ERROR WHILE FETCHING AUDIT LOGS STATUS DATA-------", error)
        } finally {
            setLoading(false)
        }
    }
    fetchAuditLogsStatusData()
    }, [timeframe])
    
    return (
        <div className='relative min-h-[300px] w-full'>
            <div className="absolute top-2 right-2 z-20">
                <FormSelect
                    className="!w-[150px] !h-[40px]"
                    options={timeframeOptions}
                    value={timeframe}
                    onChange={(e) => setTimeframe(e?.target?.value)}
                />
            </div>  
            {loading ? <Loader /> : <DoughnutChart className='absolute inset-0 z-10' title='Audit Logs Status' nested={false} data={auditLogsStatusData} dataKey="doc_count" />}
        </div>
    )
}

export default AuditLogsStatus