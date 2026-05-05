import React, { useEffect, useState } from 'react'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import { getApiData } from '../../utils/api_new'
import {Loader, Card} from '@tb/cybersio-platform-shared'
import { FileText, Activity, TriangleAlert } from 'lucide-react'

const initialStatusData = [
    {
        label: 'Total Job Executions',
        key: 'total_count_job_logs',
        value: 0
    },
    {
        label: 'Running Jobs',
        key: 'total_count_job_logs_running',
        value: 0
    },
    {
        label: 'Failed Execution Actions',
        key: 'total_count_job_logs_failed',
        value: 0
    }
]

const Executions = () => {
    const [loading, setLoading] = useState(false)
    const [statusData, setStatusData] = useState(initialStatusData)

    const ICONS = {
        total_count_job_logs: { Icon: FileText, className: 'text-blue-500' },
        total_count_job_logs_running: { Icon: Activity, className: 'text-emerald-500' },
        total_count_job_logs_failed: { Icon: TriangleAlert, className: 'text-red-500' }
    }

    const fetchRealtimeData = async () => {
        try {
            setLoading(true)
            const response = await getApiData(PAM_BACKEND_API.EXECUTION_COUNT, { period: 'monthly' })

            setStatusData(prev => {
                const newData = prev.map(item => ({
                    ...item,
                    value: response.data[item.key]
                }))
                return newData
            })
        } catch (error) {
            console.error('Error fetching real-time data:', error)
        }
        finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchRealtimeData()
    }, [])
    return loading ? <Loader /> : (
        <div className='flex gap-4 justify-between w-full'>
            { statusData && statusData.map(item => {
                const conf = ICONS[item.key] || { Icon: FileText, className: 'text-gray-400' }
                const IconComp = conf.Icon
                return (
                    <Card key={item.key} className='w-full'>
                        <div className='flex justify-between'>
                            <div>
                                <div>{item.label}</div>
                                <div className='text-center text-2xl font-bold'>{item.value ?? 0}</div>
                            </div>
                            <div className='flex items-center justify-center'>
                                <IconComp className={conf.className} />
                            </div>
                        </div>
                    </Card>
                )
            })}
        </div>
    )
}

export default Executions