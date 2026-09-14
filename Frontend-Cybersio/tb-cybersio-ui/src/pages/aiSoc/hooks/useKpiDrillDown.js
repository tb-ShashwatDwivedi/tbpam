import { useCallback, useEffect, useRef, useState } from 'react';
import { AI_SOC_PAGE_LIMIT, fetchSocAiDrillDown } from '../../../components/api/apiHelpers';
import {
  buildClientDrillData,
  buildKpiInsight,
  getKpiDrillRoot,
  getRowDrillNext,
} from '../data/kpiDrillDownConfig';

export default function useKpiDrillDown({
  dateFrom,
  dateTo,
  dashboardContext = {},
  onSessionChange,
  silentRefreshTick = 0,
  hardRefreshTick = 0,
}) {
  const [open, setOpen] = useState(false);
  const [kpi, setKpi] = useState(null);
  const [stack, setStack] = useState([]);
  const [rows, setRows] = useState([]);
  const [insight, setInsight] = useState(null);
  const [total, setTotal] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [drillNotice, setDrillNotice] = useState(null);
  const loadingRef = useRef(false);
  const stackRef = useRef([]);
  const paginationRef = useRef(null);
  const lastSilentTickRef = useRef(silentRefreshTick);
  const lastHardTickRef = useRef(hardRefreshTick);

  stackRef.current = stack;
  paginationRef.current = pagination;

  const currentStep = stack[stack.length - 1] ?? null;

  const loadStep = useCallback(
    async (step, page = 1, { append = false } = {}) => {
      if (!step) return;

      if (step.clientView) {
        const clientData = buildClientDrillData(step, dashboardContext);
        setInsight(clientData.insight ?? null);
        setRows(clientData.rows ?? []);
        setTotal(clientData.total ?? clientData.rows?.length ?? 0);
        setPagination(clientData.pagination ?? null);
        return;
      }

      setLoading(!append);
      try {
        const result = await fetchSocAiDrillDown(dateFrom, dateTo, {
          view: step.view,
          page,
          limit: AI_SOC_PAGE_LIMIT,
          ...step.filters,
        });

        if (!result) {
          if (!append) {
            setRows([]);
            setTotal(0);
            setPagination(null);
          }
          return;
        }

        const nextRows = result.rows ?? [];
        setInsight(null);
        setRows((prev) => (append ? [...prev, ...nextRows] : nextRows));
        setTotal(result.total ?? result.pagination?.total ?? nextRows.length);
        setPagination(result.pagination ?? null);
        if (!append) {
          if (result.outsideTimeframe) {
            setDrillNotice(
              'Showing latest events outside the selected timeframe. Use 7d or 30d to align with the dashboard filter.',
            );
          } else if (result.summaryOnly) {
            setDrillNotice(
              'No feature events in range. Showing UEBA rarity summary with latest known host and event context.',
            );
          } else {
            setDrillNotice(null);
          }
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
        loadingRef.current = false;
      }
    },
    [dateFrom, dateTo, dashboardContext],
  );

  const openKpi = useCallback(
    (nextKpi) => {
      const root = getKpiDrillRoot(nextKpi);
      if (!root) {
        setKpi(nextKpi);
        setStack([{ title: nextKpi.title, insight: buildKpiInsight(nextKpi) }]);
        setInsight(buildKpiInsight(nextKpi));
        setRows([]);
        setTotal(null);
        setPagination(null);
        setOpen(true);
        return;
      }

      const step = { ...root, breadcrumb: nextKpi.title };
      setKpi(nextKpi);
      setStack([step]);
      setOpen(true);
      loadStep(step, 1);
    },
    [loadStep],
  );

  const openStep = useCallback(
    (step, { kpi: stepKpi } = {}) => {
      if (!step?.view && !step?.clientView) return;
      setKpi(stepKpi ?? { title: step.title || 'Details' });
      setStack([step]);
      setOpen(true);
      loadStep(step, 1);
    },
    [loadStep],
  );

  const close = useCallback(() => {
    setOpen(false);
    setKpi(null);
    setStack([]);
    setRows([]);
    setInsight(null);
    setTotal(null);
    setPagination(null);
    setDrillNotice(null);
  }, []);

  const drillIntoRow = useCallback(
    (row) => {
      const step = stackRef.current[stackRef.current.length - 1];
      const next = getRowDrillNext(step, row);
      if (!next) return;

      setStack((prev) => [...prev, next]);
      loadStep(next, 1);
    },
    [loadStep],
  );

  const navigateTo = useCallback(
    (index) => {
      if (index < 0) return;
      setStack((prev) => {
        const nextStack = prev.slice(0, index + 1);
        const step = nextStack[nextStack.length - 1];
        if (step) loadStep(step, 1);
        return nextStack;
      });
    },
    [loadStep],
  );

  const loadMore = useCallback(async () => {
    const step = stackRef.current[stackRef.current.length - 1];
    const current = paginationRef.current;
    if (!step || step.clientView || !current || loadingRef.current) return;
    if (Number(current.page) >= Number(current.totalPages)) return;

    loadingRef.current = true;
    setLoadingMore(true);
    await loadStep(step, Number(current.page) + 1, { append: true });
  }, [loadStep]);

  useEffect(() => {
    if (!open || !currentStep?.view) {
      lastHardTickRef.current = hardRefreshTick;
      return;
    }
    if (hardRefreshTick === lastHardTickRef.current) return;
    lastHardTickRef.current = hardRefreshTick;
    loadStep(currentStep, 1);
  }, [hardRefreshTick, open, currentStep, loadStep]);

  useEffect(() => {
    if (!open || !currentStep) {
      lastSilentTickRef.current = silentRefreshTick;
      return;
    }
    if (silentRefreshTick === lastSilentTickRef.current) return;
    lastSilentTickRef.current = silentRefreshTick;

    const page = Number(paginationRef.current?.page) || 1;
    loadStep(currentStep, page);
  }, [silentRefreshTick, open, currentStep, loadStep]);

  useEffect(() => {
    const notify = onSessionChange;
    if (!notify || !open || !currentStep?.view) return undefined;

    notify({
      metricKey: `drilldown:${currentStep.view}`,
      page: Number(pagination?.page) || 1,
      limit: Number(pagination?.limit) || AI_SOC_PAGE_LIMIT,
    });

    return () => notify({ metricKey: `drilldown:${currentStep.view}`, clear: true });
  }, [open, currentStep?.view, pagination?.page, pagination?.limit, onSessionChange]);

  return {
    open,
    kpi,
    stack,
    currentStep,
    rows,
    insight,
    total,
    pagination,
    loading,
    loadingMore,
    openKpi,
    openStep,
    close,
    drillIntoRow,
    navigateTo,
    loadMore,
    drillNotice,
    hasMore:
      Boolean(currentStep?.view)
      && Boolean(pagination)
      && Number(pagination.page) < Number(pagination.totalPages),
  };
}
