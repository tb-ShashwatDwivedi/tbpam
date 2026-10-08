import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { getApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';

const PAGE_SIZE = 15;

/**
 * Windows counterpart of useLinuxActivityList — same endpoint, same server-side dedupe, because
 * both OS families land in direct_access_login_events. Stale responses are ignored, and the
 * request is deliberately not aborted (aborting left Refresh stuck on the previous rows).
 */
export const useWindowsActivityList = ({
  page,
  outcomeFilter,
  intervalDays,
  sourceIpQuery,
  connectionId,
}) => {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const requestIdRef = useRef(0);
  const hasRowsRef = useRef(false);
  const lastConnRef = useRef(connectionId);

  const ip = String(sourceIpQuery || '').trim();
  const apiSourceIp = ip.length >= 2 ? ip : undefined;

  const loadEvents = useCallback(async (override = {}) => {
    const requestId = ++requestIdRef.current;
    if (hasRowsRef.current) setRefreshing(true);
    else setLoading(true);

    const conn = override.connectionId !== undefined ? override.connectionId : connectionId;
    if (String(lastConnRef.current || '') !== String(conn || '')) {
      lastConnRef.current = conn || '';
      setRows([]);
      hasRowsRef.current = false;
      setLoading(true);
      setRefreshing(false);
    }

    try {
      const res = await getApiData(
        PAM_BACKEND_API.DIRECT_ACCESS_EVENTS(page + 1, PAGE_SIZE, {
          outcome: outcomeFilter,
          interval: intervalDays,
          sourceIp: apiSourceIp,
          connectionId: conn || undefined,
          // Without this the unpaged view would list Linux logons on the Windows page.
          sourceOs: 'windows',
        }),
        {},
        { timeoutMs: 20000 },
      );
      if (requestId !== requestIdRef.current) return;

      const nextRows = Array.isArray(res?.data) ? res.data.filter(Boolean) : [];
      const pag = res?.pagination;
      setRows(nextRows);
      hasRowsRef.current = nextRows.length > 0;
      setTotal(pag?.total ?? pag?.totalRecords ?? 0);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      toast.error(err?.response?.data?.message || 'Failed to load Windows events');
      if (!hasRowsRef.current) {
        setRows([]);
        setTotal(0);
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [page, outcomeFilter, intervalDays, apiSourceIp, connectionId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  return {
    rows,
    total,
    loading,
    refreshing,
    pageSize: PAGE_SIZE,
    reload: loadEvents,
  };
};