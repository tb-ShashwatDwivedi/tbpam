import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './ai-soc-layout.css';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import DashboardHeader from './components/DashboardHeader';
import SummaryCards from './components/SummaryCards';
import UebaKpiGrid from './components/UebaKpiGrid';
import DetectionKpiGrid from './components/DetectionKpiGrid';
import RiskKpiGrid from './components/RiskKpiGrid';
import BaselineAnomalyKpiGrid from './components/BaselineAnomalyKpiGrid';
import KpiGrid from './components/KpiGrid';
import DashboardSidebar from './components/DashboardSidebar';
import IncidentsPerDayChart from './components/IncidentsPerDayChart';
import {
  fetchSocAiEfficiencyMetrics,
  fetchSocAiIncidentsMetrics,
  fetchSocAiAverageRarityScore,
  fetchSocAiRareEventsCount,
  fetchSocAiExtremelyRareEvents,
  fetchSocAiRareUsers,
  fetchSocAiRareHosts,
  fetchSocAiRareProcesses,
  fetchSocAiRareIPs,
  fetchSocAiAIConfidenceScore,
  fetchSocAiDetectionEfficiency,
  fetchSocAiDetectorCoverage,
  fetchSocAiDetectorPerformance,
  fetchSocAiTopRiskEntities,
  fetchSocAiTopRiskHosts,
  fetchSocAiTopRiskUsers,
  fetchSocAiTopRiskProcesses,
  fetchSocAiRiskDistribution,
  fetchSocAiHostBaselines,
  fetchSocAiIPBaselines,
  fetchSocAiProcessBaselines,
  fetchSocAiTotalAnomaliesDetected,
  fetchSocAiAverageAnomalyScore,
  fetchSocAiHighConfidenceAnomalies,
  fetchSocAiTopAnomalousUsers,
  fetchSocAiTopAnomalousHosts,
  fetchSocAiTopAnomalousProcesses,
  fetchSocAiLoginAttempts,
  fetchSiemMitreDashboard,
  fetchSiemFreqRules,
  fetchIncidentTrendByPeriod,
  fetchIncidentStatsByPeriod,
  fetchIncidentStatusMixByPeriod,
  fetchIncidentAgingByPeriod,
} from '../../components/api/apiHelpers';
import {
  buildDateRangeParams,
  buildIntervalParams,
} from '../../hooks/dashboardTimeframe';
import {
  buildEfficiencySummaryCards,
  buildUebaKpis,
  buildDetectionKpis,
  buildRiskKpis,
  buildBaselineAnomalyKpis,
  buildIncidentKpis,
} from './data/aiSocKpiData';

const AUTO_REFRESH_MS = 30_000;
const AI_SOC_SKIPPED = { __aiSocSkipped: true };

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

function applySettledMetric(result, label, setter, { silent = false } = {}) {
  if (result.status === 'fulfilled') {
    if (result.value?.__aiSocSkipped) return;
    setter(result.value);
    return;
  }
  // Log message only — passing AxiosError to console.error can trip the
  // webpack-dev-server runtime overlay even when the rejection was settled.
  const reason = result.reason;
  console.error(
    `Failed to load AI SOC ${label} metrics: ${reason?.message || reason}`,
  );
  // Keep existing UI values during background refresh failures.
  if (!silent) setter(null);
}

export default function AiSocDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const timeRange = searchParams.get('timeRange');
  useEffect(() => {
    if (!timeRange) {
      setSearchParams({ timeRange: '24h' }, { replace: true });
    }
  }, [timeRange, setSearchParams]);
  const [timeframeId, setTimeframeId] = useState(timeRange || "24h");
  const [lastUpdated, setLastUpdated] = useState(() => formatTime(new Date()));
  const [queryRange, setQueryRange] = useState(() => buildDateRangeParams('24h'));
  const [efficiencyMetrics, setEfficiencyMetrics] = useState(null);
  const [incidentsMetrics, setIncidentsMetrics] = useState(null);
  const [mitreMetrics, setMitreMetrics] = useState(null);
  const [freqRulesMetrics, setFreqRulesMetrics] = useState(null);
  const [rarityMetrics, setRarityMetrics] = useState(null);
  const [rareEventsMetrics, setRareEventsMetrics] = useState(null);
  const [extremelyRareEvents, setExtremelyRareEvents] = useState(null);
  const [rareUsers, setRareUsers] = useState(null);
  const [rareHosts, setRareHosts] = useState(null);
  const [rareProcesses, setRareProcesses] = useState(null);
  const [rareIPs, setRareIPs] = useState(null);
  const [confidenceMetrics, setConfidenceMetrics] = useState(null);
  const [detectionEfficiencyMetrics, setDetectionEfficiencyMetrics] = useState(null);
  const [detectorCoverageMetrics, setDetectorCoverageMetrics] = useState(null);
  const [detectorPerformanceMetrics, setDetectorPerformanceMetrics] = useState(null);
  const [topRiskEntities, setTopRiskEntities] = useState(null);
  const [topRiskHosts, setTopRiskHosts] = useState(null);
  const [topRiskUsers, setTopRiskUsers] = useState(null);
  const [topRiskProcesses, setTopRiskProcesses] = useState(null);
  const [riskDistribution, setRiskDistribution] = useState(null);
  const [hostBaselines, setHostBaselines] = useState(null);
  const [ipBaselines, setIPBaselines] = useState(null);
  const [processBaselines, setProcessBaselines] = useState(null);
  const [totalAnomalies, setTotalAnomalies] = useState(null);
  const [avgAnomalyScore, setAvgAnomalyScore] = useState(null);
  const [highConfidenceAnomalies, setHighConfidenceAnomalies] = useState(null);
  const [topAnomalousUsers, setTopAnomalousUsers] = useState(null);
  const [topAnomalousHosts, setTopAnomalousHosts] = useState(null);
  const [topAnomalousProcesses, setTopAnomalousProcesses] = useState(null);
  const [loginAttempts, setLoginAttempts] = useState(null);
  const [incidentsPerDay, setIncidentsPerDay] = useState(null);
  const [incidentSeverityCount, setIncidentSeverityCount] = useState(null);
  const [incidentByStatus, setIncidentByStatus] = useState(null);
  const [incidentStatusMix, setIncidentStatusMix] = useState(null);
  const [incidentAging, setIncidentAging] = useState(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [silentRefreshTick, setSilentRefreshTick] = useState(0);
  const [hardRefreshTick, setHardRefreshTick] = useState(0);
  const loadInFlightRef = useRef(false);
  const navigate = useNavigate();
  const handleTimeframeChange = useCallback(
    (value) => {
      setTimeframeId(value);

      setSearchParams(
        { timeRange: value },
        { replace: true }
      );
    },
    [setSearchParams]
  );
  const summaryCards = useMemo(
    () => buildEfficiencySummaryCards(efficiencyMetrics, metricsLoading),
    [efficiencyMetrics, metricsLoading],
  );

  const dateFrom = queryRange.date_from;
  const dateTo = queryRange.date_to;

  const uebaKpis = useMemo(
    () =>
      buildUebaKpis(
        {
          rarity: rarityMetrics,
          rareEvents: rareEventsMetrics,
          extremelyRare: extremelyRareEvents,
          rareUsers,
          rareHosts,
          rareProcesses,
          rareIPs,
        },
        metricsLoading,
      ),
    [
      rarityMetrics,
      rareEventsMetrics,
      extremelyRareEvents,
      rareUsers,
      rareHosts,
      rareProcesses,
      rareIPs,
      metricsLoading,
    ],
  );

  const detectionKpis = useMemo(
    () =>
      buildDetectionKpis(
        {
          confidence: confidenceMetrics,
          efficiency: detectionEfficiencyMetrics,
          coverage: detectorCoverageMetrics,
          performance: detectorPerformanceMetrics,
        },
        metricsLoading,
      ),
    [
      confidenceMetrics,
      detectionEfficiencyMetrics,
      detectorCoverageMetrics,
      detectorPerformanceMetrics,
      metricsLoading,
    ],
  );

  const riskKpis = useMemo(
    () =>
      buildRiskKpis(
        {
          entities: topRiskEntities,
          hosts: topRiskHosts,
          users: topRiskUsers,
          processes: topRiskProcesses,
        },
        metricsLoading,
      ),
    [topRiskEntities, topRiskHosts, topRiskUsers, topRiskProcesses, metricsLoading],
  );

  const baselineAnomalyKpis = useMemo(
    () =>
      buildBaselineAnomalyKpis(
        {
          hostBaselines,
          ipBaselines,
          processBaselines,
          totalAnomalies,
          avgAnomalyScore,
          highConfidenceAnomalies,
          topAnomalousUsers,
          topAnomalousHosts,
          topAnomalousProcesses,
          loginAttempts,
        },
        metricsLoading,
      ),
    [
      hostBaselines,
      ipBaselines,
      processBaselines,
      totalAnomalies,
      avgAnomalyScore,
      highConfidenceAnomalies,
      topAnomalousUsers,
      topAnomalousHosts,
      topAnomalousProcesses,
      loginAttempts,
      metricsLoading,
    ],
  );

  const incidentKpis = useMemo(
    () => buildIncidentKpis(incidentsMetrics, metricsLoading),
    [incidentsMetrics, metricsLoading],
  );

  const loadMetrics = useCallback(async ({ silent = false } = {}) => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;

    if (!silent) setMetricsLoading(true);

    try {
      // Recompute rolling window from "now" for the selected timeframe (24h/7d/30d).
      const { date_from, date_to } = buildDateRangeParams(timeframeId);
      const { interval } = buildIntervalParams(timeframeId);
      const apply = (result, label, setter) =>
        applySettledMetric(result, label, setter, { silent });

      // While a detail modal is open, skip that metric's page=1 poll.
      // The open modal refreshes its *current* page via silentRefreshTick.
      const skipOrFetch = (metricKey, promise) => {
        return promise;
      };

      const [
        efficiencyResult,
        incidentsResult,
        mitreResult,
        freqRulesResult,
        rarityResult,
        rareEventsResult,
        extremelyRareResult,
        rareUsersResult,
        rareHostsResult,
        rareProcessesResult,
        rareIPsResult,
        confidenceResult,
        detectionEfficiencyResult,
        detectorCoverageResult,
        detectorPerformanceResult,
        topRiskEntitiesResult,
        topRiskHostsResult,
        topRiskUsersResult,
        topRiskProcessesResult,
        riskDistributionResult,
        hostBaselinesResult,
        ipBaselinesResult,
        processBaselinesResult,
        totalAnomaliesResult,
        avgAnomalyScoreResult,
        highConfidenceAnomaliesResult,
        topAnomalousUsersResult,
        topAnomalousHostsResult,
        topAnomalousProcessesResult,
        loginAttemptsResult,
        incidentsPerDayResult,
        incidentSeverityCountResult,
        incidentAgingResult,
        incidentStatusMixResult,
      ] = await Promise.allSettled([
        fetchSocAiEfficiencyMetrics(date_from, date_to),
        fetchSocAiIncidentsMetrics(date_from, date_to),
        fetchSiemMitreDashboard(date_from, date_to),
        fetchSiemFreqRules(interval),
        fetchSocAiAverageRarityScore(date_from, date_to),
        fetchSocAiRareEventsCount(date_from, date_to),
        skipOrFetch('extremelyRare', fetchSocAiExtremelyRareEvents(date_from, date_to)),
        skipOrFetch('rareUsers', fetchSocAiRareUsers(date_from, date_to)),
        skipOrFetch('rareHosts', fetchSocAiRareHosts(date_from, date_to)),
        skipOrFetch('rareProcesses', fetchSocAiRareProcesses(date_from, date_to)),
        skipOrFetch('rareIPs', fetchSocAiRareIPs(date_from, date_to)),
        fetchSocAiAIConfidenceScore(date_from, date_to),
        fetchSocAiDetectionEfficiency(date_from, date_to),
        fetchSocAiDetectorCoverage(date_from, date_to),
        fetchSocAiDetectorPerformance(date_from, date_to),
        skipOrFetch('topRiskEntities', fetchSocAiTopRiskEntities(date_from, date_to)),
        skipOrFetch('topRiskHosts', fetchSocAiTopRiskHosts(date_from, date_to)),
        skipOrFetch('topRiskUsers', fetchSocAiTopRiskUsers(date_from, date_to)),
        skipOrFetch('topRiskProcesses', fetchSocAiTopRiskProcesses(date_from, date_to)),
        fetchSocAiRiskDistribution(date_from, date_to),
        fetchSocAiHostBaselines(date_from, date_to),
        fetchSocAiIPBaselines(date_from, date_to),
        fetchSocAiProcessBaselines(date_from, date_to),
        fetchSocAiTotalAnomaliesDetected(date_from, date_to),
        fetchSocAiAverageAnomalyScore(date_from, date_to),
        fetchSocAiHighConfidenceAnomalies(date_from, date_to),
        skipOrFetch('topAnomalousUsers', fetchSocAiTopAnomalousUsers(date_from, date_to)),
        skipOrFetch('topAnomalousHosts', fetchSocAiTopAnomalousHosts(date_from, date_to)),
        skipOrFetch('topAnomalousProcesses', fetchSocAiTopAnomalousProcesses(date_from, date_to)),
        skipOrFetch('loginAttempts', fetchSocAiLoginAttempts(date_from, date_to)),
        fetchIncidentTrendByPeriod(timeframeId),
        fetchIncidentStatsByPeriod(timeframeId),
        fetchIncidentAgingByPeriod(timeframeId),
        fetchIncidentStatusMixByPeriod(timeframeId),
      ]);

      apply(efficiencyResult, 'efficiency', setEfficiencyMetrics);
      apply(incidentsResult, 'incidents', setIncidentsMetrics);
      apply(mitreResult, 'mitre', setMitreMetrics);
      apply(freqRulesResult, 'freq rules', setFreqRulesMetrics);
      apply(rarityResult, 'rarity', setRarityMetrics);
      apply(rareEventsResult, 'rare events', setRareEventsMetrics);
      apply(extremelyRareResult, 'extremely rare events', setExtremelyRareEvents);
      apply(rareUsersResult, 'rare users', setRareUsers);
      apply(rareHostsResult, 'rare hosts', setRareHosts);
      apply(rareProcessesResult, 'rare processes', setRareProcesses);
      apply(rareIPsResult, 'rare IPs', setRareIPs);
      apply(confidenceResult, 'AI confidence', setConfidenceMetrics);
      apply(detectionEfficiencyResult, 'detection efficiency', setDetectionEfficiencyMetrics);
      apply(detectorCoverageResult, 'detector coverage', setDetectorCoverageMetrics);
      apply(detectorPerformanceResult, 'detector performance', setDetectorPerformanceMetrics);
      apply(topRiskEntitiesResult, 'top risk entities', setTopRiskEntities);
      apply(topRiskHostsResult, 'top risk hosts', setTopRiskHosts);
      apply(topRiskUsersResult, 'top risk users', setTopRiskUsers);
      apply(topRiskProcessesResult, 'top risk processes', setTopRiskProcesses);
      apply(riskDistributionResult, 'risk distribution', setRiskDistribution);
      apply(hostBaselinesResult, 'host baselines', setHostBaselines);
      apply(ipBaselinesResult, 'IP baselines', setIPBaselines);
      apply(processBaselinesResult, 'process baselines', setProcessBaselines);
      apply(totalAnomaliesResult, 'total anomalies', setTotalAnomalies);
      apply(avgAnomalyScoreResult, 'average anomaly score', setAvgAnomalyScore);
      apply(highConfidenceAnomaliesResult, 'high confidence anomalies', setHighConfidenceAnomalies);
      apply(topAnomalousUsersResult, 'top anomalous users', setTopAnomalousUsers);
      apply(topAnomalousHostsResult, 'top anomalous hosts', setTopAnomalousHosts);
      apply(topAnomalousProcessesResult, 'top anomalous processes', setTopAnomalousProcesses);
      apply(loginAttemptsResult, 'login attempts', setLoginAttempts);
      apply(incidentsPerDayResult, 'incidents trend', (value) => {
        if (Array.isArray(value)) {
          setIncidentsPerDay(value);
          return;
        }
        setIncidentsPerDay(null);
      });
      apply(incidentSeverityCountResult, 'incident severity count', (value) => {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          setIncidentSeverityCount(value);
          setIncidentByStatus(
            value.status && typeof value.status === 'object' ? value.status : null,
          );
          return;
        }
        setIncidentSeverityCount(null);
        setIncidentByStatus(null);
      });
      apply(incidentAgingResult, 'incident aging', (value) => {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          setIncidentAging(value);
          return;
        }
        setIncidentAging(null);
      });
      apply(incidentStatusMixResult, 'incident status mix', setIncidentStatusMix);

      setQueryRange({ date_from, date_to });
      setLastUpdated(formatTime(new Date()));
      if (silent) {
        setSilentRefreshTick((tick) => tick + 1);
      } else {
        setHardRefreshTick((tick) => tick + 1);
      }
    } finally {
      loadInFlightRef.current = false;
      if (!silent) setMetricsLoading(false);
    }
  }, [timeframeId]);

  useEffect(() => {
    void loadMetrics({ silent: false }).catch((err) => {
      console.error(`AI SOC metrics load failed: ${err?.message || err}`);
    });
  }, [loadMetrics]);

  useEffect(() => {
    const timerId = setInterval(() => {
      void loadMetrics({ silent: true }).catch((err) => {
        console.error(`AI SOC silent refresh failed: ${err?.message || err}`);
      });
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timerId);
  }, [loadMetrics]);

  const handleRefresh = useCallback(() => {
    void loadMetrics({ silent: false }).catch((err) => {
      console.error(`AI SOC refresh failed: ${err?.message || err}`);
    });
  }, [loadMetrics]);

  const handleKpiClick = useCallback(
    (kpi) => {
      if (kpi?.clickable === false) return;
      navigate(`/cybersio/ai-soc/drill-down?timeRange=${timeRange}`, {
        state: {
          kpi,
          dateFrom,
          dateTo,
          timeframeId,
        },
      });
    },
    [navigate, dateFrom, dateTo, timeframeId],
  );

  const handleRiskTierClick = useCallback(
    (tier) => {
      const step = {
        view: 'risk-entities',
        title: `${tier.label} risk entities`,
        subtitle: `${tier.count} entities in ${tier.label} tier`,
        filters: { risk_level: tier.key },
        breadcrumb: tier.label,
      };
      navigate(`/cybersio/ai-soc/drill-down?timeRange=${timeframeId}`, {
        state: {
          step,
          stepKpi: { title: 'Risk Distribution', id: 'risk-distribution' },
          dateFrom,
          dateTo,
          timeframeId,
        },
      });
    },
    [navigate, dateFrom, dateTo, timeframeId],
  );

  const dashboardContext = useMemo(
    () => ({
      incidents: incidentsMetrics,
      efficiency: efficiencyMetrics,
      incidentAging,
      incidentByStatus,
      incidentBySeverity: incidentSeverityCount,
    }),
    [incidentsMetrics, efficiencyMetrics, incidentAging, incidentByStatus, incidentSeverityCount],
  );

  return (
    <div className="ai-soc-page theme-text-primary">
      <DashboardHeader
        lastUpdated={lastUpdated}
        onRefresh={handleRefresh}
        timeframeId={timeframeId}
        onTimeframeChange={handleTimeframeChange}
        loading={metricsLoading}
      />

      <div className="ai-soc-grid">
        {/* <div className="md:col-span-2">
          <SummaryCards cards={summaryCards} />
        </div> */}

        <div className="ai-soc-main space-y-3">
          <UebaKpiGrid kpis={uebaKpis} onKpiClick={handleKpiClick} />

          <DetectionKpiGrid
            kpis={detectionKpis}
            detectorPerformance={detectorPerformanceMetrics}
            metricsLoading={metricsLoading}
            onKpiClick={handleKpiClick}
          />

          <RiskKpiGrid
            kpis={riskKpis}
            riskDistribution={riskDistribution}
            metricsLoading={metricsLoading}
            onKpiClick={handleKpiClick}
            onRiskTierClick={handleRiskTierClick}
          />

          <BaselineAnomalyKpiGrid
            kpis={baselineAnomalyKpis}
            onKpiClick={handleKpiClick}
          />

          <KpiGrid
            data={incidentStatusMix}
            kpis={incidentKpis}
            metricsLoading={metricsLoading}
            mitreMetrics={mitreMetrics}
            freqRulesMetrics={freqRulesMetrics}
            onKpiClick={handleKpiClick}
          />

          <IncidentsPerDayChart data={incidentsPerDay} loading={metricsLoading} />
        </div>

        <DashboardSidebar
          incidentAging={incidentAging}
          incidentByStatus={incidentByStatus}
          incidentBySeverity={incidentSeverityCount}
          metricsLoading={metricsLoading}
        />
      </div>
    </div>
  );
}
