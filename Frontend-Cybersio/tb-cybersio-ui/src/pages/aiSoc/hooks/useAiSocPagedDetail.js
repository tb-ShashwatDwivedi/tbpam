import { useCallback, useEffect, useRef, useState } from 'react';
import { AI_SOC_PAGE_LIMIT } from '../../../components/api/apiHelpers';

function fallbackPagination(rowCount, total) {
  const resolvedTotal = total != null ? Number(total) || 0 : Number(rowCount) || 0;
  return {
    page: 1,
    limit: AI_SOC_PAGE_LIMIT,
    total: resolvedTotal,
    totalPages: Math.max(1, Math.ceil(resolvedTotal / Math.max(AI_SOC_PAGE_LIMIT, 1))),
  };
}

/**
 * Seeds a detail panel from dashboard page-1 data and appends pages on scroll.
 *
 * While open:
 * - Dashboard silent poll should SKIP this metric's page=1 fetch.
 * - `silentRefreshTick` makes this hook re-fetch the *current* page instead.
 */
export default function useAiSocPagedDetail({
  open,
  seedKey = null,
  metricKey = null,
  seedRows = [],
  seedTotal,
  seedPagination = null,
  fetchPage,
  onSessionChange,
  silentRefreshTick = 0,
  hardRefreshTick = 0,
}) {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingRef = useRef(false);
  const paginationRef = useRef(null);
  const fetchPageRef = useRef(fetchPage);
  const sentinelRef = useRef(null);
  const listRef = useRef(null);
  const activeKeyRef = useRef(null);
  const hasSeededRef = useRef(false);
  const lastSilentTickRef = useRef(silentRefreshTick);
  const lastHardTickRef = useRef(hardRefreshTick);
  const onSessionChangeRef = useRef(onSessionChange);

  fetchPageRef.current = fetchPage;
  paginationRef.current = pagination;
  onSessionChangeRef.current = onSessionChange;

  // Force reseed after manual refresh / timeframe change.
  useEffect(() => {
    if (!open) {
      lastHardTickRef.current = hardRefreshTick;
      return;
    }
    if (hardRefreshTick === lastHardTickRef.current) return;
    lastHardTickRef.current = hardRefreshTick;
    hasSeededRef.current = false;
  }, [hardRefreshTick, open]);

  useEffect(() => {
    if (!open || !seedKey) {
      activeKeyRef.current = null;
      hasSeededRef.current = false;
      setRows([]);
      setPagination(null);
      loadingRef.current = false;
      setLoadingMore(false);
      return;
    }

    const isNewOpen = activeKeyRef.current !== seedKey;
    if (isNewOpen) {
      activeKeyRef.current = seedKey;
      hasSeededRef.current = false;
      loadingRef.current = false;
      setLoadingMore(false);
      lastSilentTickRef.current = silentRefreshTick;
    }

    const initialRows = Array.isArray(seedRows) ? seedRows : [];
    const nextPagination =
      seedPagination || fallbackPagination(initialRows.length, seedTotal);
    const hasSeedPayload =
      initialRows.length > 0 || seedPagination != null || seedTotal != null;

    if (isNewOpen || !hasSeededRef.current) {
      if (!hasSeedPayload) {
        setRows([]);
        setPagination(null);
        return;
      }
      hasSeededRef.current = true;
      setRows(initialRows);
      setPagination(nextPagination);
      return;
    }

    // Same modal still open: only sync totals from dashboard page-1 seed (if any).
    setPagination((prev) => {
      if (!prev) return nextPagination;
      return {
        ...prev,
        total: nextPagination.total,
        totalPages: nextPagination.totalPages,
        limit: nextPagination.limit ?? prev.limit,
      };
    });
  }, [open, seedKey, seedRows, seedTotal, seedPagination]);

  // Publish current page so dashboard can skip page=1 poll for this metric.
  useEffect(() => {
    const notify = onSessionChangeRef.current;
    if (!notify || !open || !metricKey) return undefined;

    notify({
      metricKey,
      page: Number(pagination?.page) || 1,
      limit: Number(pagination?.limit) || AI_SOC_PAGE_LIMIT,
    });

    return () => {
      notify({ metricKey, clear: true });
    };
  }, [open, metricKey, pagination?.page, pagination?.limit]);

  // Silent poll: refresh the current page (not page 1).
  useEffect(() => {
    if (!open || !hasSeededRef.current) {
      lastSilentTickRef.current = silentRefreshTick;
      return;
    }
    if (silentRefreshTick === lastSilentTickRef.current) return;
    lastSilentTickRef.current = silentRefreshTick;

    const current = paginationRef.current;
    const fetchCurrent = fetchPageRef.current;
    if (!fetchCurrent || !current || loadingRef.current) return;

    const page = Number(current.page) || 1;
    const limit = Number(current.limit) || AI_SOC_PAGE_LIMIT;

    let cancelled = false;
    (async () => {
      try {
        const result = await fetchCurrent(page);
        if (cancelled || !result) return;

        const nextRows = Array.isArray(result.rows) ? result.rows : [];
        setRows((prev) => {
          if (page <= 1) return nextRows;
          const keepCount = (page - 1) * limit;
          return [...prev.slice(0, keepCount), ...nextRows];
        });
        setPagination({
          ...(result.pagination || current),
          page,
          limit: result.pagination?.limit ?? limit,
        });
      } catch (error) {
        console.error('Failed to refresh open AI SOC detail page:', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [silentRefreshTick, open]);

  const hasMore =
    Boolean(fetchPage)
    && Boolean(pagination)
    && Number(pagination.page) < Number(pagination.totalPages);

  const loadMore = useCallback(async () => {
    const current = paginationRef.current;
    const fetchNext = fetchPageRef.current;
    if (!fetchNext || !current || loadingRef.current) return;
    if (Number(current.page) >= Number(current.totalPages)) return;

    loadingRef.current = true;
    setLoadingMore(true);
    try {
      const nextPage = Number(current.page) + 1;
      const result = await fetchNext(nextPage);
      if (!result) return;

      const nextRows = Array.isArray(result.rows) ? result.rows : [];
      setRows((prev) => [...prev, ...nextRows]);
      setPagination(
        result.pagination
        || {
          ...current,
          page: nextPage,
        },
      );
    } finally {
      loadingRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !hasMore) return undefined;
    const sentinel = sentinelRef.current;
    const root = listRef.current;
    if (!sentinel || !root) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { root, rootMargin: '80px', threshold: 0 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [open, hasMore, loadMore, rows.length]);

  const handleListScroll = useCallback(
    (event) => {
      const el = event.currentTarget;
      if (!el || !hasMore || loadingRef.current) return;
      const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 64;
      if (nearBottom) loadMore();
    },
    [hasMore, loadMore],
  );

  return {
    rows,
    total: pagination?.total ?? seedTotal ?? rows.length,
    hasMore,
    loadingMore,
    loadMore,
    handleListScroll,
    listRef,
    sentinelRef,
  };
}
