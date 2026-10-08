import { useEffect, useMemo, useState } from 'react';
import { getApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';

/** Windows (RDP) assets, once when the page opens. Search filters that list in the browser. */
export const useRdpAssetPicker = () => {
  const [allAssets, setAllAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getApiData(
          PAM_BACKEND_API.DIRECT_ACCESS_RDP_ASSETS({ limit: 300 }),
          {},
          { timeoutMs: 20000 },
        );
        if (cancelled) return;
        setAllAssets(Array.isArray(res?.data) ? res.data : []);
        setError('');
      } catch (err) {
        if (cancelled) return;
        setAllAssets([]);
        setError(err?.response?.data?.message || 'Could not load assets');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allAssets;
    return allAssets.filter((a) => {
      const name = String(a.connection_name || '').toLowerCase();
      const host = String(a.hostname || '').toLowerCase();
      const id = String(a.connection_id || '');
      return name.includes(q) || host.includes(q) || id.includes(q);
    });
  }, [allAssets, query]);

  return {
    assets: filteredAssets,
    assetCount: allAssets.length,
    loading,
    error,
    query,
    setQuery,
  };
};