import React, { useState, useEffect } from 'react'
import { API } from '../../components/api/main'
import { getData, buildBackendSseUrl } from '../../components/api/fetchApi'
import { AreaChartComp, DoughnutChart } from '@tb/cybersio-platform-shared'
import { COLORS } from '../../components/constant/colors'
import { useNavigate } from 'react-router-dom'

const formatCPU = (data) => {
    const keys = data?.labels || []
    const values = data?.data || []

    return values.map((value, index) => {
        return {
            time: value[0] * 1000,
            Total: (value[6] + value[7]).toFixed(2),
            User: value[6].toFixed(2),
            System: value[7].toFixed(2),
        }
    })
}

const formatSystemIO = (data) => {
    const keys = data?.labels || []
    const values = data?.data || []
    return values.map((value, index) => {
        return {
            time: value[0] * 1000,
            DiskWrite: Math.abs(value[1]).toFixed(2),
            DiskRead: Math.abs(value[2]).toFixed(2)
        }
    })
}


const NacDashboard = ({ interval }) => {
    const [cpuUsageData, setCpuUsageData] = useState({})
    const [systemIOUsageData, setSystemIOUsageData] = useState({})
    const [auditLogsData, setAuditLogsData] = useState([])
    const navigate = useNavigate()
    const formattedCPU = formatCPU(cpuUsageData)
    formattedCPU.reverse()
    const formattedSystemIO = formatSystemIO(systemIOUsageData)
    formattedSystemIO.reverse()

    useEffect(() => {
        const fetchAuditLogs = async () => {
            try {
                const response = await getData(API.NAC_AUDIT_LOGS(interval))


                setAuditLogsData(response?.map(item => ({
                    key: item?.auth_status,
                    doc_count: parseInt(item?.total_count)
                })))
            } catch (error) {
                console.error("Error fetching audit logs:", error);
            }
        }
        fetchAuditLogs()

    }, [interval])
    useEffect(() => {
        let eventSource
        try {
            eventSource = new EventSource(buildBackendSseUrl(API.NAC_CHART_DATA))
        } catch (error) {
            console.error('NAC chart SSE URL error:', error)
            return undefined
        }

        eventSource.addEventListener('cpu_usage', (event) => {
            const data = JSON.parse(event.data)
            setCpuUsageData(data?.data)
        })
        eventSource.addEventListener('system_io_usage', (event) => {
            const data = JSON.parse(event.data)
            setSystemIOUsageData(data?.data)
        })

        eventSource.onerror = (event) => {
            console.error('Error:', event)
        }
        return () => {
            eventSource.close()
            console.log("----------CONNECTION CLOSED FOR DASHBOARD STATUS----------")
        }
    }, [])

    return (
        <div className="grid grid-cols-10 gap-2 mt-4">
            <div className="col-span-7">
                <AreaChartComp title="Cpu Usage (%)" data={formattedCPU} xAxisDataKey="time" yAxisDataKey="guest_nice" colors={COLORS} timetype="time" onAreaClick={() => navigate('/nac')} />

            </div>
            <div className="col-span-3">
                <DoughnutChart title="Audit Logs" data={auditLogsData} onPieClick={() => navigate('/nac')} />
            </div>

            <div className="col-span-10">
                <AreaChartComp
                    title="System IO Usage (kb/s)"
                    data={formattedSystemIO}
                    xAxisDataKey="time"
                    yAxisDataKey="DiskWrite"
                    colors={COLORS}
                    timetype="time"
                    onAreaClick={() => navigate('/nac')}
                />
            </div>
        </div>

    )
}

export default NacDashboard