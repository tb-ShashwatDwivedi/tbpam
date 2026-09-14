import React from 'react'
import { Card, BarChartComp } from '@tb/cybersio-platform-shared'
import { useState, useEffect } from 'react';
import { Activity, Database, HardDrive, AlertTriangle, AlertCircle, XCircle, AlertOctagon, Info, Bell, Bug, RefreshCw, Timer, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API } from '../../components/api/main';
import { getData } from '../../components/api/fetchApi';
import { getDateRange } from '../../components/helpers/getDateRange';


function SyslogDashboard({ interval, refresh }) {
    const [barChartData, setBarChartData] = useState([]);
    const [dashboardStats, setDashboardStats] = useState(null);
    const [severityData, setSeverityData] = useState([]);
    const [errors, setErrors] = useState({ chart: null, severity: null, stats: null });
    const navigate = useNavigate();


    const getSeverityConfig = (severityValue) => {
        const configs = {
            0: { name: 'EMERGENCY', color: 'text-red-600', bgColor: 'bg-red-50', icon: AlertTriangle },
            1: { name: 'ALERT', color: 'text-red-500', bgColor: 'bg-red-50', icon: AlertCircle },
            2: { name: 'CRITICAL', color: 'text-red-400', bgColor: 'bg-red-50', icon: XCircle },
            3: { name: 'ERROR', color: 'text-orange-500', bgColor: 'bg-orange-50', icon: AlertOctagon },
            4: { name: 'WARNING', color: 'text-yellow-500', bgColor: 'bg-yellow-50', icon: Bell },
            5: { name: 'NOTICE', color: 'text-blue-500', bgColor: 'bg-blue-50', icon: Info },
            6: { name: 'INFO', color: 'text-green-500', bgColor: 'bg-green-50', icon: Bug },
            7: { name: 'DEBUG', color: 'text-gray-500', bgColor: 'bg-gray-50', icon: Bug }
        };
        return configs[severityValue] || configs[6]; // Default to INFO if not found
    };

    const fetchData = async () => {

        try {
            const { startDate, endDate } = getDateRange(interval);
            console.log("start date in syslog", startDate, endDate);

            const chartResponse = await Promise.all([
                getData(API.SYSLOG_GET_MESSAGE_COUNT, { date_from: startDate, date_to: endDate }),
                getData(API.SYSLOG_GET_SEVERITY_COUNT, { date_from: startDate, date_to: endDate }),
                getData(API.SYSLOG_GET_DASHBOARD_SUMMARY, { date_from: startDate, date_to: endDate })
            ]);
            const [messageCounts, severityCounts, summary] = chartResponse;
            // Chart data
            if (Array.isArray(messageCounts) && messageCounts.length > 0) {
                setBarChartData(messageCounts);
                setErrors(prev => ({ ...prev, chart: null }));
            } else {
                setBarChartData([]);
                setErrors(prev => ({ ...prev, chart: 'No log volume data for the selected time range.' }));
            }
            // Severity data
            if (Array.isArray(severityCounts) && severityCounts.length > 0) {
                setSeverityData(severityCounts);
                setErrors(prev => ({ ...prev, severity: null }));
            } else {
                setSeverityData([]);
                setErrors(prev => ({ ...prev, severity: 'No severity data for the selected time range.' }));
            }

            // Summary/stats data
            if (summary && typeof summary === 'object' && Object.keys(summary).length > 0) {
                setDashboardStats(summary);
                setErrors(prev => ({ ...prev, stats: null }));
            } else {
                setDashboardStats(null);
                setErrors(prev => ({ ...prev, stats: 'No summary available for the selected time range.' }));
            }

        } catch (error) {
            // toast.error(error?.response?.data?.message || error?.message);
            setBarChartData([]);
            setSeverityData([]);
            setDashboardStats(null);
            setErrors({
                chart: 'Failed to load log volume data. Please try again.',
                severity: 'Failed to load severity data. Please try again.',
                stats: 'Failed to load dashboard summary. Please try again.'
            });
        } finally {

        }
    };
    useEffect(() => {
        fetchData();
    }, [interval, refresh]);

    const handleSearchClick = () => {
        navigate('/siem/syslog/search');

    }
    const handleSourcesClick = () => {
        navigate('/siem/syslog/sources');

    }


    return (
        <div className='space-y-4'>
            {/* Dashboard Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <Card onClick={handleSearchClick} className='cursor-pointer'>
                    <div className="flex items-center justify-between gap-2">
                        <div >
                            <p className="text-xs md:text-sm whitespace-nowrap theme-text-secondary">Total Events</p>
                            <p className="text-2xl font-bold theme-text-primary">{dashboardStats?.totalEvents ?? '—'}</p>
                            {/* {errors.stats && <p className="text-[11px] text-red-500 mt-1">{errors.stats}</p>} */}
                            {/* <p className="text-xs text-green-500">↑ 12% from yesterday</p> */}
                        </div>
                        <Activity className="w-8 h-8 text-blue-500" />
                    </div>
                </Card>

                <Card fullHeight onClick={handleSourcesClick} className='cursor-pointer'>
                    <div className="flex items-center justify-between gap-2">
                        <div >
                            <p className="text-xs md:text-sm whitespace-nowrap theme-text-secondary">Data Sources</p>
                            <p className="text-2xl font-bold theme-text-primary">{dashboardStats?.totalSources ?? '—'}</p>
                            {/* <p className="text-xs text-green-500">All connected</p> */}
                        </div>
                        <Database className="w-8 h-8 text-green-500" />
                    </div>
                </Card>

                <Card fullHeight>
                    <div className="flex items-center justify-between gap-2">
                        <div>
                            <p className="text-xs md:text-sm whitespace-nowrap theme-text-secondary">Storage Used</p>
                            <p className="text-2xl font-bold theme-text-primary">{dashboardStats?.storage ?? '—'}</p>
                            {/* <p className="text-xs text-yellow-500">78% capacity</p> */}
                        </div>
                        <HardDrive className="w-8 h-8 text-yellow-500" />
                    </div>
                </Card>
            </div>

            {/* Bar Chart and Severity Levels in Flex Layout */}
            <div className="flex gap-4">
                <div className="flex-1">
                    <BarChartComp
                        data={barChartData}
                        xAxisKey="key"
                        yAxisKey="doc_count"
                        height={300}
                        barSize={25}
                        color="#3b82f6"
                        title="Log Volume Trend"
                        onBarClick={() => navigate(`/siem/syslog/search`)}
                    />
                    {/* {errors.chart && (
            <div className="mt-2 text-sm text-red-500">{errors.chart}</div>
          )} */}
                </div>
                <div className="flex-1">
                    <Card>
                        <div className="p-4">
                            <h3 className="text-lg font-semibold theme-text-primary mb-4">Log Severity Metrics</h3>
                            {/* <h3 className="text-lg font-semibold theme-text-primary mb-4">Log Severity Metrics</h3> */}
                            {errors.severity && (
                                <div className="text-sm  mb-3">{errors.severity}</div>
                            )}
                            <div className="space-y-3">
                                {severityData.map((severity) => {
                                    const config = getSeverityConfig(severity.severity_value);
                                    const IconComponent = config.icon;
                                    const maxCount = Math.max(...severityData.map(s => s.count));
                                    const percentage = maxCount > 0 ? (severity.count / maxCount) * 100 : 0;

                                    return (
                                        <div key={severity?.severity_value} className="space-y-1">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <IconComponent className={`w-4 h-4 ${config.color}`} />
                                                    <span className={`text-sm font-medium ${config.color}`}>{severity?.severity_name}</span>
                                                </div>
                                                <span className={`text-sm font-bold ${config.color}`}>
                                                    {severity?.count?.toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="w-full bg-gray-200 rounded-full h-2">
                                                <div
                                                    className={`h-2 rounded-full ${config.color.replace('text-', 'bg-')}`}
                                                    style={{ width: `${percentage}%` }}
                                                ></div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

        </div>
    )
}
export default SyslogDashboard
