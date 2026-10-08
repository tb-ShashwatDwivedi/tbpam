import { useCallback, useState } from 'react';
import { getApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';

/** Open detail modal: show list row immediately, fetch full raw_line in background. */
export const useEventDetail = () => {
  const [detailEvent, setDetailEvent] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const openEventDetail = useCallback(async (row) => {
    if (!row?.id) return;
    setDetailEvent(row);
    setDetailLoading(true);
    try {
      const res = await getApiData(PAM_BACKEND_API.DIRECT_ACCESS_EVENT(row.id));
      if (res?.data) setDetailEvent(res.data);
    } catch {
      /* keep partial row */
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const closeEventDetail = useCallback(() => {
    setDetailEvent(null);
    setDetailLoading(false);
  }, []);

  return { detailEvent, detailLoading, openEventDetail, closeEventDetail };
};
