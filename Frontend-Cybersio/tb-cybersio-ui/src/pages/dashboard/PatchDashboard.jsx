import React, { useEffect, useState } from 'react';
import {
    Server,
    Shield,
    AlertTriangle,
    CheckCircle,
    Clock,
    TrendingUp,
    TrendingDown,
} from 'lucide-react';
import StatCard from '../../components/StatCard';
import {
    BarChartComp,
    DoughnutChart,
    Card,
} from '@tb/cybersio-platform-shared';
import { getData } from '../../components/api/fetchApi';
import { useNavigate } from 'react-router-dom';
import { BarChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Bar } from 'recharts';

const PatchDashboard = ({ refresh }) => {
    const [hosts, setHosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [osDistribution, setOsDistribution] = useState([]);
    const [patchTrends, setPatchTrends] = useState([]);
    const [error, setError] = useState(null);
    const navigate = useNavigate();

    // Color scheme for StatCard
    const colors = {
        blue: { text: 'text-blue-600 dark:text-blue-400' },
        green: { text: 'text-green-600 dark:text-green-400' },
        orange: { text: 'text-orange-600 dark:text-orange-400' },
        red: { text: 'text-red-600 dark:text-red-400' },
    };

    /**
     * Calculate OS distribution from hosts data
     */
    const calculateOSDistribution = (hostsData) => {
        const osCounts = {};
        hostsData.forEach((host) => {
            let os = (host.os_type || 'Unknown').toLowerCase();
            if (os.includes('windows')) os = 'Windows';
            else if (os.includes('linux') || os.includes('gnu')) os = 'Linux';
            else if (os.includes('mac')) os = 'macOS';
            else os = 'Other';
            osCounts[os] = (osCounts[os] || 0) + 1;
        });

        return Object.entries(osCounts).map(([name, value]) => ({
            name,
            doc_count: value,
            key: name,
        }));
    };

    /**
     * Main data fetching function using Promise.allSettled
     */
    const fetchDashboardData = async () => {
        setLoading(true);
        setError(null);

        try {
            const [hostsResponse, trendsResponse] = await Promise.allSettled([
                getData('/v1/tbva/allhosts'),
                getData('/v1/tbva/PatcheStatusTimeline?range=month'),
            ]);

            console.log("host response", hostsResponse, trendsResponse);


            // Handle hosts data
            if (hostsResponse.status === 'fulfilled') {
                const data = hostsResponse.value;
                console.log("os distribution", data);

                if (Array.isArray(data)) {
                    setHosts(data);
                    setOsDistribution(calculateOSDistribution(data));
                } else if (data?.success && Array.isArray(data.data)) {
                    setHosts(data.data);
                    setOsDistribution(calculateOSDistribution(data.data));
                } else {
                    setHosts([]);
                    setOsDistribution([]);
                }
            } else {
                console.error('Failed to fetch hosts:', hostsResponse.reason);
                setHosts([]);
                setOsDistribution([]);
            }

            // Handle patch trends data
            if (trendsResponse.status === 'fulfilled') {
                const data = trendsResponse.value;
                if (Array.isArray(data)) {
                    const trends = data.map((item) => ({
                        month: item.month,
                        success: Number(item.patches) || 0,
                        failed: Number(item.failed) || 0,
                    }));
                    setPatchTrends(trends);
                } else if (data?.status === 'success' && Array.isArray(data.data)) {
                    const trends = data.data.map((item) => ({
                        month: item.month,
                        success: Number(item.patches) || 0,
                        failed: Number(item.failed) || 0,
                    }));
                    setPatchTrends(trends);
                } else {
                    setPatchTrends([]);
                }
            } else {
                console.error('Failed to fetch patch trends:', trendsResponse.reason);
                setPatchTrends([]);
            }
        } catch (error) {
            console.error('Error fetching dashboard data:', error);
            setError(error.message);
            setHosts([]);
            setOsDistribution([]);
            setPatchTrends([]);
        } finally {
            setLoading(false);
        }
    };

    // Fetch data on component mount
    useEffect(() => {
        fetchDashboardData();
    }, [refresh]);

    // Calculate statistics
    const totalAssets = hosts.length;
    const patchedAssets = hosts[0]?.patched_asset_count || 0;
    const pendingPatches = hosts[0]?.pending_patch_count || 0;
    const criticalVulnerabilities =
        (parseInt(hosts[0]?.windows_vul_count) || 0) +
        (parseInt(hosts[0]?.linux_vul_count) || 0);

    // StatCard data
    const statCardsData = [
        {
            title: 'Total Assets',
            value: loading ? '...' : totalAssets.toLocaleString(),
            icon: Server,
            color: 'blue',
        },
        {
            title: 'Patched Assets',
            value: loading ? '...' : patchedAssets.toLocaleString(),
            icon: CheckCircle,
            color: 'green',
        },
        {
            title: 'Pending Patches',
            value: loading ? '...' : pendingPatches.toLocaleString(),
            icon: AlertTriangle,
            color: 'orange',
        },
        {
            title: 'Critical Vulnerabilities',
            value: loading ? '...' : criticalVulnerabilities.toLocaleString(),
            icon: Shield,
            color: 'red',
        },
    ];

    console.log("stat card data", statCardsData, osDistribution);


    return (
        <div className="space-y-6">
            {/* Header */}
            {/* <div className="flex justify-between items-center">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                    Patch Management Dashboard
                </h1>
            </div> */}

            {/* Error State */}
            {error && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-4 rounded-lg">
                    <p className="text-red-800 dark:text-red-400">
                        <span className="font-semibold">Error:</span> {error}
                    </p>
                </div>
            )}

            {/* Stat Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                {statCardsData.map((stat, index) => (
                    <StatCard
                        key={stat.title}
                        stat={stat}
                        colors={colors}
                        onClick={() => navigate('/patch/assets')}
                    />
                ))}
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* OS Distribution */}
                <div>
                    {loading ? (
                        <Card fullHeight fullWidth>
                            <div className="flex items-center justify-center h-80">
                                <p className="text-gray-500 dark:text-gray-400">Loading OS distribution...</p>
                            </div>
                        </Card>
                    ) : osDistribution.length === 0 ? (
                        <Card fullHeight fullWidth>
                            <div className="flex items-center justify-center h-80">
                                <p className="text-gray-500 dark:text-gray-400">No OS data available</p>
                            </div>
                        </Card>
                    ) : (
                        <DoughnutChart
                            data={osDistribution}
                            title="OS Distribution"
                            showPopover={false}
                            onPieClick={() => navigate('/patch/assets')}

                        />
                    )}
                </div>

                {/* Patch Trends */}
                <div>
                    {loading || patchTrends.length === 0 ? (
                        <Card fullHeight fullWidth>
                            <div className="flex items-center justify-center h-80">
                                <p className="text-gray-500 dark:text-gray-400">
                                    {loading ? 'Loading patch deployment trends...' : 'No patch trend data available'}
                                </p>
                            </div>
                        </Card>
                    ) : (
                        // <BarChartComp
                        //     data={patchTrends}
                        //     xAxisKey="month"
                        //     yAxisKey="success"
                        //     title="Patch Deployment Trends"
                        //     color="#2563EB"
                        //     height={300}
                        //     showPopover={false}
                        //     barSize={20}
                        // />
                        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/60 dark:to-indigo-950/60 p-6 rounded-lg shadow-sm border border-blue-200 dark:border-blue-800">
                            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">Patch Deployment Trends</h2>
                            <ResponsiveContainer width="100%" height={300}>
                                {(() => {
                                    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                    let chartData, maxValue;

                                    if (loading || patchTrends.length === 0) {
                                        chartData = patchTrends;
                                        maxValue = 0;
                                    } else {
                                        // Create a map of existing data
                                        const dataMap = new Map(patchTrends.map(item => [item.month, item]));

                                        // Ensure all months have data
                                        chartData = months.map(month => ({
                                            month,
                                            success: Math.round(dataMap.get(month)?.success || 0),
                                            failed: Math.round(dataMap.get(month)?.failed || 0)
                                        }));

                                        // Calculate max value for Y-axis
                                        maxValue = Math.max(
                                            ...chartData.map(item => Math.max(item.success, item.failed))
                                        );
                                    }

                                    return (
                                        <BarChart data={chartData}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="month" />
                                            <YAxis
                                                allowDecimals={false}
                                                domain={[0, Math.max(5, maxValue + 1)]}
                                                ticks={Array.from({ length: Math.max(5, maxValue + 2) }, (_, i) => i)}
                                            />
                                            <Tooltip />
                                            <Bar dataKey="success" fill="#2563EB" name="Successful Patches" cursor="pointer"
                                                onClick={() => navigate(`/patch`)} />
                                            <Bar dataKey="failed" fill="#EF4444" name="Failed Patches" cursor="pointer"
                                                onClick={() => navigate(`/patch`)} />
                                        </BarChart>
                                    );
                                })()}
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PatchDashboard;