import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
    ChevronRight,
    ChevronLeft,
    ArrowLeft,
} from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { buildDateRangeParams } from '../../hooks/dashboardTimeframe';
import DetailPanelListFooter from './components/DetailPanelListFooter';
import DrillEntityRow from './components/DrillEntityRow';
import DrillRecordCard from './components/DrillRecordCard';
import { isDrillLeafView } from './components/drillRowUtils';
import useKpiDrillDown from './hooks/useKpiDrillDown';
import {
    fetchIncidentStatsByPeriod,
    fetchIncidentAgingByPeriod,
} from '../../components/api/apiHelpers';

function useIncidentDashboardContext(timeframeId) {
    const [incidentsMetrics, setIncidentsMetrics] = React.useState(null);
    const [incidentAging, setIncidentAging] = React.useState(null);
    const [incidentBySeverity, setIncidentBySeverity] = React.useState(null);
    const [loading, setLoading] = React.useState(true);
    const [incidentByStatus, setIncidentByStatus] = React.useState(null);

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            try {
                const [incidentsResult, agingResult] = await Promise.allSettled([
                    fetchIncidentStatsByPeriod(timeframeId),
                    fetchIncidentAgingByPeriod(timeframeId),
                ]);

                if (cancelled) return;

                if (incidentsResult.status === 'fulfilled' && incidentsResult.value) {
                    const val = incidentsResult.value;
                    setIncidentsMetrics(val);
                    if (val && typeof val === 'object' && !Array.isArray(val)) {
                        setIncidentBySeverity(
                            val.status && typeof val.status === 'object' ? val.status : null,
                        );
                    }
                    setIncidentByStatus(
                        val.status && typeof val.status === 'object' ? val.status : null,
                    );
                }

                if (agingResult.status === 'fulfilled' && agingResult.value) {
                    setIncidentAging(agingResult.value);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        load();
        return () => {
            cancelled = true;
        };
    }, [timeframeId]);

    return useMemo(
        () => ({
            incidents: incidentsMetrics,
            efficiency: null,
            incidentAging,
            incidentByStatus,
            incidentBySeverity,
            loading,
        }),
        [incidentsMetrics, incidentAging, incidentByStatus, incidentBySeverity, loading],
    );
}

export default function KpiDrillDownPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const listRef = useRef(null);
    const sentinelRef = useRef(null);

    const state = location.state || {};
    const initialKpi = state.kpi;
    const initialStep = state.step;
    const initialStepKpi = state.stepKpi;
    const initialTimeframe = state.timeframeId || '24h';
    const initialDateFrom = state.dateFrom;
    const initialDateTo = state.dateTo;
    const [searchParams] = useSearchParams()
    const timeRange = searchParams.get('timeRange')
    const drillDateRange = useMemo(() => {
        if (initialDateFrom && initialDateTo) {
            return { date_from: initialDateFrom, date_to: initialDateTo };
        }
        return buildDateRangeParams(initialTimeframe);
    }, [initialTimeframe, initialDateFrom, initialDateTo]);

    const dateFrom = drillDateRange.date_from;
    const dateTo = drillDateRange.date_to;

    const dashboardContextRaw = useIncidentDashboardContext(initialTimeframe);
    const dashboardContext = useMemo(
        () => ({
            incidents: dashboardContextRaw.incidents,
            efficiency: dashboardContextRaw.efficiency,
            incidentAging: dashboardContextRaw.incidentAging,
            incidentByStatus: dashboardContextRaw.incidentByStatus,
            incidentBySeverity: dashboardContextRaw.incidentBySeverity,
        }),
        [dashboardContextRaw],
    );

    const drillDown = useKpiDrillDown({
        dateFrom,
        dateTo,
        dashboardContext,
    });

    useEffect(() => {
        if (initialStep) {
            drillDown.openStep(initialStep, { kpi: initialStepKpi });
        } else if (initialKpi) {
            drillDown.openKpi(initialKpi);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const {
        stack,
        rows,
        insight,
        total,
        loading,
        loadingMore,
        hasMore,
        drillNotice,
        drillIntoRow,
        navigateTo,
        loadMore,
        kpi,
    } = drillDown;

    useEffect(() => {
        if (!hasMore) {
            return undefined;
        }

        const sentinel = sentinelRef.current;
        const root = listRef.current;

        if (!sentinel || !root) {
            return undefined;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (
                    entries.some(
                        (entry) => entry.isIntersecting
                    )
                ) {
                    loadMore?.();
                }
            },
            {
                root,
                rootMargin: '80px',
                threshold: 0,
            }
        );

        observer.observe(sentinel);

        return () => observer.disconnect();
    }, [
        hasMore,
        loadMore,
        rows.length,
    ]);

    const currentStep =
        stack[stack.length - 1];

    const view = currentStep?.view;

    const title =
        currentStep?.title ||
        kpi?.title ||
        'Details';

    const isLeaf = isDrillLeafView(view, currentStep);

    const handleBackToDashboard = useCallback(() => {
        navigate(`/cybersio/ai-soc?timeRange=${timeRange}`, {
            replace: true,
            state: { timeframeId: initialTimeframe, fromDrillDown: true },
        });
    }, [navigate, initialTimeframe]);

    const handleBackOneLevel = useCallback(() => {
        if (stack.length > 1) {
            navigateTo(stack.length - 2);
        } else {
            handleBackToDashboard();
        }
    }, [stack.length, navigateTo, handleBackToDashboard]);

    return (
        <div className="-m-6 -mt-3 px-3 pt-0 pb-4 min-h-full w-full theme-text-primary">
            <header className="sticky top-0 z-40 -mx-3 px-3 py-3 mb-3 backdrop-blur-md theme-bg-primary/80 border-b theme-border-primary">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        {stack.length > 0 && (
                            <nav className="flex flex-wrap items-center gap-1 mb-1.5 text-[10px] theme-text-secondary">
                                <button
                                    type="button"
                                    onClick={handleBackToDashboard}
                                    className="truncate max-w-[140px] hover:theme-text-primary transition-colors"
                                >
                                    AI SOC Dashboard
                                </button>
                                {stack.map((step, index) => (
                                    <React.Fragment
                                        key={`${step.view || step.clientView}-${index}`}
                                    >
                                        <ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                navigateTo(index)
                                            }
                                            className={`truncate max-w-[180px] hover:theme-text-primary transition-colors ${index ===
                                                stack.length - 1
                                                ? 'font-semibold theme-text-primary'
                                                : ''
                                                }`}
                                        >
                                            {step.breadcrumb ||
                                                step.title}
                                        </button>
                                    </React.Fragment>
                                ))}
                            </nav>
                        )}

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={handleBackToDashboard}
                                className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors shrink-0"
                                title="Back to Dashboard"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </button>
                            {stack.length > 1 && (
                                <button
                                    type="button"
                                    onClick={handleBackOneLevel}
                                    className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors shrink-0"
                                    title="Up one level"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                            )}

                            <div className="min-w-0">
                                <h1 className="text-base font-semibold leading-tight theme-text-primary truncate">
                                    {title}
                                </h1>
                                <p className="text-[10px] leading-tight theme-text-secondary mt-0.5 truncate">
                                    {drillNotice ||
                                        currentStep?.subtitle ||
                                        (total != null
                                            ? `${total} total`
                                            : kpi?.sub || 'Drill-down details')}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            <div className="w-full">
                {drillNotice && (
                    <div className="mb-3 rounded-lg border theme-border-primary theme-bg-primary/60 px-3 py-2">
                        <p className="text-[10px] theme-text-secondary">
                            {drillNotice}
                        </p>
                        <p className="text-[10px] theme-text-secondary mt-0.5 opacity-80">
                            {currentStep?.subtitle ||
                                (total != null ? `${total} total` : '')}
                        </p>
                    </div>
                )}

                {(insight ||
                    currentStep?.insight) && (
                        <div className="mb-3 rounded-lg border theme-border-primary theme-bg-primary p-3 space-y-2">
                            {(insight ||
                                currentStep?.insight)?.value !=
                                null && (
                                    <p className="text-2xl font-bold theme-text-primary tabular-nums">
                                        {(insight ||
                                            currentStep?.insight).value}
                                    </p>
                                )}

                            {(insight ||
                                currentStep?.insight)?.formula && (
                                    <p className="text-[10px] theme-text-secondary">
                                        {(insight ||
                                            currentStep?.insight).formula}
                                    </p>
                                )}

                            {(insight ||
                                currentStep?.insight)?.source && (
                                    <p className="text-[10px] theme-text-secondary opacity-70">
                                        Source:{' '}
                                        {(insight ||
                                            currentStep?.insight).source}
                                    </p>
                                )}

                            {(insight ||
                                currentStep?.insight)?.sub && (
                                    <p className="text-[10px] theme-text-secondary">
                                        {(insight ||
                                            currentStep?.insight).sub}
                                    </p>
                                )}
                        </div>
                    )}

                {loading && (
                    <p className="text-[11px] theme-text-secondary py-8 text-center">
                        Loading…
                    </p>
                )}

                {!loading && (
                    <ul
                        ref={listRef}
                        className={`overflow-y-auto overflow-x-hidden ${
                            isLeaf ? 'space-y-2.5' : 'space-y-1.5'
                        }`}
                        style={{ maxHeight: 'calc(100vh - 220px)' }}
                        onScroll={(e) => {
                            const el = e.currentTarget;

                            if (!hasMore || loadingMore) {
                                return;
                            }

                            const nearBottom =
                                el.scrollTop +
                                el.clientHeight >=
                                el.scrollHeight - 64;

                            if (nearBottom) {
                                loadMore?.();
                            }
                        }}
                    >
                        {rows.length === 0 &&
                            !loadingMore && (
                                <li className="text-[11px] theme-text-secondary py-4 rounded-lg border theme-border-primary theme-bg-primary/60 px-3">
                                    No details available
                                </li>
                            )}

                        {rows.map((row) => {
                            const clickable =
                                row.drillable !== false &&
                                !isLeaf;

                            return (
                                <li key={row.id || row.key}>
                                    {isLeaf ? (
                                        <DrillRecordCard
                                            row={row}
                                            view={view}
                                        />
                                    ) : (
                                        <DrillEntityRow
                                            row={row}
                                            view={view}
                                            clickable={clickable}
                                            onClick={() =>
                                                drillIntoRow(row)
                                            }
                                        />
                                    )}
                                </li>
                            );
                        })}

                        {hasMore && (
                            <li
                                ref={sentinelRef}
                                className="h-1 list-none"
                                aria-hidden
                            />
                        )}

                        <DetailPanelListFooter
                            loadingMore={
                                loadingMore
                            }
                        />
                    </ul>
                )}
            </div>
        </div>
    );
}
