import React from 'react'
import Header from '../../components/header/Header'
import { Card, LineChartComp, AreaChartComp, PiChartComp, fetchConfig, useSharedUser } from '@tb/cybersio-platform-shared';
import { Activity, AlertTriangle, CheckCircle, Shield, RefreshCw } from 'lucide-react';
import ComplianceStatus from './ComplianceStatus';
import Vulnerability from './Vulnerability ';
import { API } from '../../components/api/main';
import { getData } from '../../components/api/fetchApi';
import { getDateRange } from '../../components/helpers/getDateRange';
import { useNavigate } from 'react-router-dom';
import VaDashboard from './VaDashboard';
import PatchDashboard from './PatchDashboard';
import NacDashboard from './NacDashboard';
import SyslogDashboard from './SyslogDashboard';


function DashboardLegacy() {
    const [topBarData, setTopBarData] = React.useState({});
    const [alertLevelEvolution, setAlertLevelEvolution] = React.useState([]);
    const [loading, setLoading] = React.useState(false);
    const [complianceMetrics, setComplianceMetrics] = React.useState([]);
    const [vulnerabilityData, setVulnerabilityData] = React.useState([]);
    const [top5Agents, setTop5Agents] = React.useState([]);
    const [top5Vulnerability, setTop5Vulnerability] = React.useState([]);
    const [alertEvolutionOverTime, setAlertEvolutionOverTime] = React.useState([]);
    const [selectedInterval, setSelectedInterval] = React.useState('24h');
    const [products, setProducts] = React.useState([]);
    const [refresh, setRefresh] = React.useState(false);
    const { licenseAlerts } = useSharedUser();
    console.log("licenseAlerts", licenseAlerts);
    const navigate = useNavigate();

    const expiredSupportProducts = Array.isArray(licenseAlerts)
      ? [...new Set(
          licenseAlerts
            .filter(a => a?.isSupportExpired)
            .map(a => a?.productName)
            .filter(Boolean)
        )]
      : [];
    const showSupportTicker = expiredSupportProducts.length > 0;
    const supportTickerText = `Support expired for: ${expiredSupportProducts.join(' | ')}. Please renew support to continue receiving updates and assistance.`;
    console.log("expiredSupportProducts", expiredSupportProducts);


    const fetchData = async (interval = selectedInterval) => {
        setLoading(true);
        try {
            const { startDate, endDate } = getDateRange(interval);
            const [siemSecurityEventsData, complianceMetricsData, vulnerability, mitreAttackData] = await Promise.allSettled([
                getData(API.SIEM_SECURITY_EVENTS, { date_from: startDate, date_to: endDate }),
                getData(API.ALL_COMPLIANCE_SCORES, { date_from: startDate, date_to: endDate }),
                getData(API.SIEM_VULNERABILITY, { date_from: startDate, date_to: endDate }),
                getData(API.SIEM_MITRE_ATTACK, { date_from: startDate, date_to: endDate }),

            ]);

            if (siemSecurityEventsData.status === 'fulfilled') {
                const data = siemSecurityEventsData.value;
                setTopBarData(data.result || {});
                setAlertLevelEvolution(data.Top_10_Alert_level_evolution || []);
                setTop5Agents(data.Top_5_Agents || []);

            }
            if (complianceMetricsData.status === 'fulfilled') {
                setComplianceMetrics(complianceMetricsData.value || []);
            }
            if (vulnerability.status === 'fulfilled') {
                console.log("vulnerability?.value?.Top_5_Vulnerabilities", vulnerability?.value?.Top_5_Vulnerabilities);

                setVulnerabilityData(vulnerability?.value?.result || []);
                setTop5Vulnerability(vulnerability?.value?.Top_5_Vulnerabilities || []);
            }
            if (mitreAttackData.status === 'fulfilled') {
                setAlertEvolutionOverTime(mitreAttackData?.value?.Alert_evolution_over_time || []);
            }

        } catch (error) {
            console.log("error", error);
        } finally {
            setLoading(false);
        }
    };

    React.useEffect(() => {
        const fetchConfigData = async () => {
            try {
                const configData = await fetchConfig();
                const parseConfigProducts = JSON.parse(configData?.Configuration || '[]');
                // const featureWithOne = parseConfigProducts?.filter(feature => Object.values(feature)[0] === "1");
                const enabledProducts = parseConfigProducts.flatMap(feature => {
                    const [key, value] = Object.entries(feature)[0];

                    // Case 1: normal features
                    if (value === "1") {
                        return key; // va, patch, iam...
                    }

                    // Case 2: siem (nested object)
                    if (typeof value === "object") {
                        return Object.entries(value)
                            .filter(([, v]) => v === "1")
                            .map(([nestedKey]) => nestedKey); // comprehensive, dashboard, syslog
                    }

                    return [];
                });

                setProducts(enabledProducts);
            } catch (error) {
                console.log("error", error);

            }

        };
        fetchConfigData();
    }, [])

    React.useEffect(() => {
        fetchData(selectedInterval);
    }, [selectedInterval]);

    const handleRefreshClick = () => {
        fetchData(selectedInterval);
        setRefresh(!refresh);
    };

    const handleChartClick = (path) => {
        navigate(path)
    };
    console.log("enabled products", products);

    return (
        <>
            <style>
                {`
                    @keyframes supportMarquee {
                        0% { transform: translateX(0); }
                        100% { transform: translateX(-50%); }
                    }
                    .support-marquee-track {
                        display: inline-flex;
                        white-space: nowrap;
                        will-change: transform;
                        animation: supportMarquee 24s linear infinite;
                    }
                `}
            </style>
            {showSupportTicker && (
                <div
                    className="mb-4 overflow-hidden border border-red-300 bg-red-600 text-white"
                    style={{
                        marginTop: '-1.5rem',
                        marginLeft: '-1.5rem',
                        marginRight: '-1.5rem'
                    }}
                >
                    <div className="support-marquee-track py-2 font-medium">
                        <span>{supportTickerText} | </span>
                        <span>{supportTickerText} | </span>
                    </div>
                </div>
            )}
            <div className="space-y-4">
                <Header
                    heading="CyberSIO Dashboard"
                    description="Centralized visibility and control across your security operations."
                />
                <div className="flex justify-end mt-2 items-center">
                    <select
                        value={selectedInterval}
                        onChange={(e) => {
                            const val = e.target.value;
                            setSelectedInterval(val);

                        }}
                        className="bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
                    >
                        <option value="1h">Last Hour</option>
                        <option value="24h">Last 24 Hours</option>
                        <option value="7d">Last 7 Days</option>
                        <option value="30d">Last 30 Days</option>
                    </select>

                    <button
                        onClick={handleRefreshClick}
                        disabled={loading}
                        title={loading ? 'Refreshing...' : 'Refresh'}
                        className="ml-3 p-2 bg-gray-800 border border-gray-700 rounded text-white disabled:opacity-50"
                    >
                        <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                </div>
                {
                    (products.includes('siem') || products.includes('syslog') || products.includes('ueba') || products.includes('soar')) && (
                        <div className="flex justify-between items-center">
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                                Threat Management Dashboard
                            </h1>
                        </div>
                    )
                }
                {
                    products.includes('dashboard') && (
                        <div className='space-y-4'>
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4">
                                <Card fullHeight onClick={() => handleChartClick('/siem/securityEvents')}>
                                    <div className="flex hover:cursor-pointer items-center justify-between">
                                        <div>
                                            <p className="text-sm theme-text-secondary">Total Events</p>
                                            <p className="text-2xl font-bold theme-text-primary">{topBarData?.Total}</p>
                                        </div>
                                        <Activity className="w-8 h-8 text-blue-500" />
                                    </div>
                                </Card>

                                <Card fullHeight onClick={() => handleChartClick('/siem/securityEvents')}>
                                    <div className="flex items-center justify-between  hover:cursor-pointer ">
                                        <div>
                                            <p className="text-sm theme-text-secondary">Level 12 or above alert</p>
                                            <p className="text-2xl font-bold text-red-600">{topBarData?.Level_12_or_above_alerts}</p>
                                        </div>
                                        <AlertTriangle className="w-8 h-8 text-red-500" />
                                    </div>
                                </Card>

                                <Card fullHeight onClick={() => handleChartClick('/siem/securityEvents')}>
                                    <div className="flex items-center justify-between  hover:cursor-pointer ">
                                        <div>
                                            <p className="text-sm theme-text-secondary">Authentication failure</p>
                                            <p className="text-2xl font-bold text-red-600">{topBarData?.Authentication_failure}</p>
                                        </div>
                                        <Shield className="w-8 h-8 text-red-500" />
                                    </div>
                                </Card>

                                <Card fullHeight onClick={() => handleChartClick('/siem/securityEvents')}>
                                    <div className="flex items-center justify-between  hover:cursor-pointer ">
                                        <div>
                                            <p className="text-sm theme-text-secondary">Authentication success</p>
                                            <p className="text-2xl font-bold text-green-600">{topBarData?.Authentication_success}</p>
                                        </div>
                                        <CheckCircle className="w-8 h-8 text-green-500" />
                                    </div>
                                </Card>
                            </div>
                            <div className="flex flex-col lg:flex-row gap-2 w-full">
                                <div className="lg:w-3/5 w-full">
                                    <AreaChartComp showPopover popoverContent={
                                        <>
                                            <div className='text-xs'>Key = rule.level</div>
                                            <div className='text-xs'>Value = doc_count</div>
                                        </>} title="Top 10 Alert level evolution" data={alertLevelEvolution} xAxisDataKey={"date"} onAreaClick={() => handleChartClick("/siem/securityEvents")} />
                                </div>
                                <div className="lg:w-2/5 w-full">
                                    <Vulnerability vulnerabilityData={vulnerabilityData} onDataClick={() => handleChartClick("/siem/vulnerablilityDetection")} />

                                </div>
                            </div>
                            <div className="flex flex-col lg:flex-row gap-2 w-full">
                                <div className="lg:w-1/2 w-full">
                                    <PiChartComp title="Top 5 Vulnerability" dataKey="doc_count"
                                        nameKey="key" data={top5Vulnerability} />
                                </div>
                                <div className="lg:w-1/2 w-full">
                                    <PiChartComp title="Top 5 Agents" dataKey="doc_count"
                                        nameKey="key" data={top5Agents} />
                                </div>
                            </div>
                        </div>
                    )
                }
                {
                    products.includes('syslog') && (
                        <SyslogDashboard interval={selectedInterval} refresh={refresh} />
                    )
                }

                {
                    products.includes('ueba') && (
                        <div className='space-y-4'>
                            <ComplianceStatus complianceMetrics={complianceMetrics} onDataClick={() => handleChartClick("/ueba/compliance")} />
                            <LineChartComp title="Alerts evolution over time" onLineClick={() => handleChartClick("/ueba/mitre")} data={alertEvolutionOverTime} />
                        </div>
                    )
                }
                {
                    (products.includes('va') || products.includes('patch')) && (
                        <div className="flex justify-between items-center">
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                                Risk Management Dashboard
                            </h1>
                        </div>
                    )
                }

                {
                    products.includes('va') && (
                        <VaDashboard interval={selectedInterval} refresh={refresh} />
                    )
                }
                {
                    products.includes('patch') && (
                        <PatchDashboard refresh={refresh} />
                    )
                }
                {
                    (products.includes('iam') || products.includes('pam') || products.includes('nac')) && (
                        <div className="flex justify-between items-center">
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                                Identity Management Dashboard
                            </h1>
                        </div>
                    )
                }
                {
                    products.includes('nac') && (
                        <NacDashboard interval={selectedInterval} />
                    )
                }
            </div>
        </>
    )
}

export default DashboardLegacy
