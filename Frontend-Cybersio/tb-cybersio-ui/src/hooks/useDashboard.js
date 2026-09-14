import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  threatHuntingDashboard,
  fetchSiemAgentsSummaryStatus,
  fetchSiemTopMitreAndAgents,
  fetchSiemFimEvents,
  fetchPatchDeployKpi,
  fetchPatchDeployChart,
  fetchSoarDashboardMttr,
  fetchSoarPlaybookExecutionOverview,
  fetchSoarResolutionRate,
  fetchSoarExecutionModeOverview,
  fetchIncidentTrendByPeriod,
  fetchSoarCaseOverview,
  fetchIncidentStatsByPeriod,
  fetchUebaHighRiskUsersCount,
  fetchUebaAnomalyTrend,
  fetchUebaTotalAnomalies,
  fetchUebaBaselineAnomalyCategoryDistribution,
  fetchIamRealmUsersCount,
  fetchIamAdminUsers,
  fetchIamFailedLoginsByPeriod,
  fetchPamKpiGraphs,
  fetchPamKpis,
  fetchNacDashboardData,
  fetchVaScannerDashboardSummary,
  fetchVaScannerTimeline,
  fetchVaCybersioScannerSummary,
  fetchVaTopVulnerableAssets,
} from '../components/api/apiHelpers';
import {
  DASHBOARD_TIMEFRAMES,
  buildIntervalParams,
  buildDateRangeParams,
  buildDashboardParams,
  buildPatchChartDateRange,
} from './dashboardTimeframe';

const DashboardContext = createContext(null);

export function DashboardProvider({ children, defaultTimeframeId = '24h' }) {
  const [timeframeId, setTimeframeId] = useState(defaultTimeframeId);
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    const range = buildDateRangeParams(timeframeId);
    const intervalParams = buildDashboardParams(timeframeId, 'interval');
    const patchChartRange = buildPatchChartDateRange(timeframeId);
    const soarRange = patchChartRange;

    const entries = [
      ['threatHunting', () => threatHuntingDashboard(range.date_from, range.date_to)],
      ['siemAgentsSummary', () => fetchSiemAgentsSummaryStatus()],
      ['siemTopMitre', () => fetchSiemTopMitreAndAgents(timeframeId)],
      ['siemFimEvents', () => fetchSiemFimEvents(timeframeId)],
      ['patchDeployKpi', () => fetchPatchDeployKpi(intervalParams)],
      [
        'patchFailedDeployChart',
        () =>
          fetchPatchDeployChart(
            patchChartRange.date_from,
            patchChartRange.date_to,
            'failed_deploy',
          ),
      ],
      [
        'patchTotalDeployChart',
        () =>
          fetchPatchDeployChart(
            patchChartRange.date_from,
            patchChartRange.date_to,
            'total',
          ),
      ],
      ['soarMttr', () => fetchSoarDashboardMttr(soarRange.date_from, soarRange.date_to)],
      [
        'soarPlaybookOverview',
        () => fetchSoarPlaybookExecutionOverview(soarRange.date_from, soarRange.date_to),
      ],
      ['soarResolutionRate', () => fetchSoarResolutionRate(soarRange.date_from, soarRange.date_to)],
      [
        'soarExecutionMode',
        () => fetchSoarExecutionModeOverview(soarRange.date_from, soarRange.date_to),
      ],
      [
        'soarIncidentsPerDay',
        () => fetchIncidentTrendByPeriod(timeframeId),
      ],
      ['soarCaseOverview', () => fetchSoarCaseOverview(soarRange.date_from, soarRange.date_to)],
      [
        'soarIncidentSeverityCount',
        () => fetchIncidentStatsByPeriod(timeframeId),
      ],
      ['uebaHighRiskUsers', () => fetchUebaHighRiskUsersCount(range.date_from, range.date_to)],
      ['uebaAnomalyTrend', () => fetchUebaAnomalyTrend(range.date_from, range.date_to)],
      ['uebaTotalAnomalies', () => fetchUebaTotalAnomalies(range.date_from, range.date_to)],
      [
        'uebaBaselineAnomalyCategory',
        () => fetchUebaBaselineAnomalyCategoryDistribution(range.date_from, range.date_to),
      ],
      ['iamRealmUsersCount', () => fetchIamRealmUsersCount()],
      ['iamAdminUsers', () => fetchIamAdminUsers()],
      ['iamFailedLogins', () => fetchIamFailedLoginsByPeriod(undefined, timeframeId)],
      ['pamKpiGraphs', () => fetchPamKpiGraphs()],
      ['pamKpis', () => fetchPamKpis()],
      ['nacDashboard', () => fetchNacDashboardData()],
      ['vaScannerSummary', () => fetchVaScannerDashboardSummary(intervalParams)],
      ['vaScannerTimeline', () => fetchVaScannerTimeline(intervalParams)],
      ['vaSeveritySummary', () => fetchVaCybersioScannerSummary(intervalParams)],
      ['vaTopVulnerableAssets', () => fetchVaTopVulnerableAssets(intervalParams)],
    ];

    const settled = await Promise.allSettled(entries.map(([, fn]) => fn()));

    const nextData = {};
    const nextErrors = {};
    entries.forEach(([key], i) => {
      const r = settled[i];
      if (r.status === 'fulfilled') {
        nextData[key] = r.value;
      } else {
        nextData[key] = null;
        const reason = r.reason;
        nextErrors[key] =
          reason?.response?.data?.message ||
          reason?.message ||
          String(reason || 'Request failed');
      }
    });

    setData(nextData);
    setErrors(nextErrors);
    setLoading(false);
  }, [timeframeId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const value = useMemo(
    () => ({
      timeframes: DASHBOARD_TIMEFRAMES,
      timeframeId,
      setTimeframeId,
      data,
      errors,
      loading,
      refetch,
      /** Alias for SIEM widgets; same as `data.threatHunting` */
      threatHuntingDashboardData: data.threatHunting ?? null,
    }),
    [timeframeId, data, errors, loading, refetch],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}


export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error('useDashboard must be used within DashboardProvider');
  }
  return ctx;
}

export {
  DASHBOARD_TIMEFRAMES,
  getTimeframeDateBounds,
  buildIntervalParams,
  buildDateRangeParams,
  buildDashboardParams,
  formatDateOnly,
  buildPatchChartDateRange,
} from './dashboardTimeframe';
