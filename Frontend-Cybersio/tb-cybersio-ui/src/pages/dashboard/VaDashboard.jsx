import React, { useCallback, useEffect, useState } from 'react'
import StatCard from '../../components/StatCard'
import { ScanText, CircleX, ListEnd, ShieldCheck, RefreshCw } from 'lucide-react'
import { API } from '../../components/api/main'
import { getData } from '../../components/api/fetchApi'
import { AreaChartComp, StackedBarChart, RotatedBarChart } from '@tb/cybersio-platform-shared'
import { useNavigate } from 'react-router-dom'
const CHART_HEIGHT = 300;
const chartColor = "#15C9ED";

function VaDashboard({ interval, refresh }) {
    const [dashboardStats, setDashboardStats] = useState({ totalScans: 0, secureScans: 0, failedScans: 0, scheduledScans: 0 })
    const [totalScans, setTotalScans] = useState([])
    const [cwe, setCwe] = useState([])
    const [cvesCount, setCvesCount] = useState([])
    const navigate = useNavigate()

    const handleRedirect = (path) => {
        navigate(path)
    }
    const fetchData = useCallback(async () => {
        try {
            // setLoading(true);
            const response = await Promise.allSettled([
                getData(API.GET_VA_DASHBOARD_STATS, { interval }),
                // getApiData(API_LIST.NETWORK_SCAN_SUMMARY, {interval}),
                // getApiData(API_LIST.WEB_SCAN_SUMMARY, {interval}),

                getData(API.VA_DASHBOARD_TOTAL_SCANS, { interval }),
                getData(API.VA_CWE, { interval }),
                getData(API.VA_CVE, { interval }),
                // getApiData(API_LIST.OS_SCAN_SUMMARY, {interval})
            ])

            const [dashboardStatsRes, totalScansRes, cwe, cves] = response.map(result => result.value)
            console.log("cwe", cves);

            setDashboardStats(dashboardStatsRes || dashboardStats)
            // setNetworkScanSummary(formatData(networkScanSummaryRes ||[]))              
            // setWebScanSummary(formatData(webScanSummaryRes ||[]))
            // setSslScanSummary(formatSslData(sslScanSummaryRes ||[]))
            setTotalScans(totalScansRes?.points || [])
            setCwe(cwe || [])
            setCvesCount(cves?.topCriticalCves || [])
            // setOsScanSummary(formatData(osScanSummaryRes) || [])           
        } catch (error) {
            console.error("Error fetching dashboard data:", error);
        } finally {
            // setLoading(false)
        }
    }, [interval])


    useEffect(() => {
        fetchData()
    }, [interval, refresh])

    const stats = [
        { title: 'Total Scans', value: dashboardStats?.totalScans, icon: ScanText, color: 'blue' },
        { title: 'Secure Scans', value: dashboardStats?.secureScans, icon: ShieldCheck, color: 'green' },
        { title: 'Failed Scans', value: dashboardStats?.failedScans, icon: CircleX, color: 'red' },
        { title: 'Scheduled Scans', value: dashboardStats?.scheduledScans, icon: ListEnd, color: 'yellow' },
    ]
    const colors = {
        red: { text: 'text-red-500 dark:text-red-600' },
        yellow: { text: 'text-yellow-400 dark:text-yellow-500' },
        blue: { text: 'text-blue-500 dark:text-blue-600' },
        green: { text: 'text-green-500 dark:text-green-600' },
    }

    return (
        <div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                {stats.map((stat, index) => {
                    return (
                        <StatCard key={index} stat={stat} colors={colors} onClick={() => handleRedirect("/va/scan-templates")} />
                    )
                })}
            </div>
            <div className="mb-2">
                <AreaChartComp onAreaClick={() => handleRedirect("/va/scan-templates")} title="Total Scans" data={totalScans} xAxisDataKey="date" margin={{ top: 7, right: 7, left: 7, bottom: 7 }} />
            </div>
            <div className='flex gap-2 col-span-2 items-stretch'>
                <RotatedBarChart
                    data={cvesCount}
                    xAxisKey="key"
                    yAxisKey="doc_count"
                    // color={chartColor.cves}
                    radius={[7, 7, 7, 7]}
                    barSize={30}
                    height={300}
                    title="Top Critical CVEs"
                    onBarClick={() => handleRedirect("/va/scan-history")}
                />
                <StackedBarChart
                    title="Common Weakness Enumeration (CWE)"
                    data={cwe} transformDataNeeded={false} height={CHART_HEIGHT}
                    onBarClick={() => handleRedirect("/va/scan-history")} />
            </div>
        </div>
    )
}

export default VaDashboard