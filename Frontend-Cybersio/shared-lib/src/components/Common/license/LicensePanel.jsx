import React, { useEffect, useMemo, useState } from 'react';
import { X, RefreshCw, AlertTriangle, CheckCircle2, Clock, Ban, Shield } from 'lucide-react';
import { fetchConfig } from '../../../config';
import { useUser } from '../contexts/UserContext';
import { getLicenseStatus } from './getLicenseStatus';
import { getLicenseDetailRows, getCapacityDisplayItems } from './licenseProductFields';
import {
  PRODUCT_LIVE_SSE,
  PRODUCT_LIVE_REST,
  parseLiveSsePayload,
  mergeLiveCapacityOverrides,
  getLicensedProductIds,
  getRestUtilizationProductIds,
  getToolLiveRestPollTargets,
  hasLicensedProduct,
  getLiveCapacityOverrides,
  buildUtilizationRestUrl,
  buildToolLiveRestUrl,
  LIVE_UTILIZATION_REST_POLL_MS,
} from './licenseLiveMetrics';

export default function LicensePanel({ isOpen, onClose, setIsBreached, setIsExpired }) {
  const { user, userProfile, setLicenseAlerts, setSiemEps } = useUser();
  const isAdmin = ["cyb.admin", "cyb.super_admin", "admin", "super_admin"].some(
    role =>
      userProfile?.catalog_permissions?.some(
        itm => itm.permission_name === role
      )
  );

  const [licenses, setLicenses] = useState([]);
  const [platformLicense, setPlatformLicense] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const token = useMemo(() => localStorage.getItem('access_token') || '', []);
  const [epsMap, setEpsMap] = useState({});
  const [products, setProducts] = useState([]);
  const [liveMetricsByProductId, setLiveMetricsByProductId] = useState({});
  const [utilizationMap, setUtilizationMap] = useState({});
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
  useEffect(() => {
    fetchConfigData();
  }, []);

  // useEffect(() => {
  //   if (isOpen) {
  //     loadLicenses();
  //   }
  // }, [isOpen]);
  useEffect(() => {
    loadLicenses();
  }, []);
  const normalizeKey = (key) =>
    key?.toString().trim().toLowerCase();

  const getSupportBreachInfo = (lic) => {
    const supportStartDate = lic?.support_start_date;
    const supportEndDate = lic?.support_end_date;

    if (!supportStartDate || !supportEndDate) return null;

    const start = new Date(supportStartDate);
    const end = new Date(supportEndDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;

    // Skip placeholder support windows where start and end are identical.
    if (start.getTime() === end.getTime()) return null;

    const now = Date.now();
    if (now < start.getTime()) {
      return {
        licenseId: lic.license_id,
        productId: lic.product_id,
        productName: lic.product_name,
        licenseKey: lic.license_key,
        supportStartDate,
        supportEndDate,
        isSupportExpired: false
      };
    }

    if (now > end.getTime()) {
      return {
        licenseId: lic.license_id,
        productId: lic.product_id,
        productName: lic.product_name,
        licenseKey: lic.license_key,
        supportStartDate,
        supportEndDate,
        isSupportExpired: true
      };
    }

    return null;
  };
  const startEpsStream = (url, { syncSiemEpsToContext = false } = {}) => {
    const eventSource = new EventSource(url);
    eventSource.addEventListener("monitor", (event) => {
      try {
        const parsed = JSON.parse(event.data);
        const eps = parsed?.data;

        if (eps?.licenseKey) {
          const entry = {
            maxEPS: eps.maxEPS,
            maxStorageGB: eps.maxStorageGB,
            currentEPS: eps.currentEPS,
            currentStorageGB: eps?.currentStorageGB,
            licenseMaxEPS: eps?.licenseMaxEPS,
            licenseMaxStorageGB: eps?.licenseMaxStorageGB,
            isBreach: eps?.isBreach,
          };
          setEpsMap(prev => ({
            ...prev,
            [normalizeKey(eps.licenseKey)]: entry,
          }));
          if (syncSiemEpsToContext) {
            setSiemEps(entry);
          }
        }

      } catch (e) {
        console.error("Bad monitor event", e);
      }
    });
    eventSource.onerror = (err) => {
      console.error("SSE error", err);
      eventSource.close();
    };

    return eventSource;
  };
  useEffect(() => {
    let streams = [];

    const init = async () => {
      const baseUrl = localStorage.getItem("BACKEND_URL");
      const streamToken = localStorage.getItem("access_token");
      if (!products || products.length === 0) return;

      // If SIEM exists
      if (products.includes("dashboard")) {
        const siemStream = startEpsStream(
          baseUrl + `/tbsiem/eps/Monitoring?token=${streamToken}`,
          { syncSiemEpsToContext: true }
        );
        streams.push(siemStream);
      }

      // If SYSLOGNG exists
      if (products.includes("syslog")) {
        const syslogStream = startEpsStream(
          baseUrl + `/syslog/monitor?token=${streamToken}`
        );
        streams.push(syslogStream);
      }
    };
    init();
    return () => {
      streams.forEach(stream => stream?.close());
      setSiemEps(null);
    };
  }, [products.length, setSiemEps]);

  useEffect(() => {
    let streams = [];
    const baseUrl = localStorage.getItem("BACKEND_URL");
    const streamToken = localStorage.getItem("access_token");
    const licensedProductIds = getLicensedProductIds(licenses);

    Object.entries(PRODUCT_LIVE_SSE).forEach(([productId, config]) => {
      const productIdNum = Number(productId);

      if (!licensedProductIds.has(productIdNum)) {
        setLiveMetricsByProductId((prev) => {
          if (prev[productId] == null) return prev;
          const next = { ...prev };
          delete next[productId];
          return next;
        });
        return;
      }

      if (!baseUrl || !streamToken) return;

      const streamUrl = `${baseUrl.replace(/\/$/, '')}${config.ssePath}?token=${encodeURIComponent(streamToken)}`;
      const liveStream = new EventSource(streamUrl);
      liveStream.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          const metrics = parseLiveSsePayload(productId, parsed);
          if (metrics) {
            setLiveMetricsByProductId((prev) => ({ ...prev, [productId]: metrics }));
          }
        } catch (e) {
          console.error(`Live metrics SSE parse error (product ${productId})`, e);
        }
      };
      liveStream.onerror = (err) => {
        console.error(`Live metrics SSE error (product ${productId})`, err);
        liveStream.close();
      };
      streams.push(liveStream);
    });

    return () => {
      streams.forEach((stream) => stream?.close());
    };
  }, [licenses]);

  useEffect(() => {
    let cancelled = false;
    const intervals = [];
    const baseUrl = localStorage.getItem("BACKEND_URL");
    const restProductIds = getRestUtilizationProductIds(licenses);

    if (!baseUrl || !token || restProductIds.length === 0) {
      return undefined;
    }

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    const pollUtilization = async (productId) => {
      try {
        const res = await fetch(buildUtilizationRestUrl(baseUrl, productId), { headers });
        if (!res.ok || cancelled) return;

        const data = await res.json();
        if (!data?.license_id || cancelled) return;

        setUtilizationMap((prev) => ({
          ...prev,
          [data.license_id]: data,
        }));
      } catch (e) {
        console.error(`License utilization REST poll failed (product ${productId})`, e);
      }
    };

    restProductIds.forEach((productId) => {
      pollUtilization(productId);
      intervals.push(
        setInterval(() => pollUtilization(productId), LIVE_UTILIZATION_REST_POLL_MS)
      );
    });

    return () => {
      cancelled = true;
      intervals.forEach((id) => clearInterval(id));
    };
  }, [licenses, token]);

  useEffect(() => {
    let cancelled = false;
    const intervals = [];
    const baseUrl = localStorage.getItem("BACKEND_URL");
    const licensedProductIds = getLicensedProductIds(licenses);
    const pollTargets = getToolLiveRestPollTargets(licenses);

    Object.keys(PRODUCT_LIVE_REST).forEach((productId) => {
      if (!licensedProductIds.has(Number(productId))) {
        setLiveMetricsByProductId((prev) => {
          if (prev[productId] == null) return prev;
          const next = { ...prev };
          delete next[productId];
          return next;
        });
      }
    });

    if (!baseUrl || !token || pollTargets.length === 0) {
      return undefined;
    }

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    pollTargets.forEach(({ productId, restPath, extract }) => {
      const pollSource = async () => {
        const url = buildToolLiveRestUrl(baseUrl, restPath);
        if (!url) return;

        try {
          const res = await fetch(url, { headers });
          if (!res.ok || cancelled) return;

          const body = await res.json();
          const partial = extract(body);
          if (!partial || typeof partial !== 'object') return;

          setLiveMetricsByProductId((prev) => ({
            ...prev,
            [productId]: mergeLiveCapacityOverrides(prev[productId], partial),
          }));
        } catch (e) {
          console.error(`Tool live metrics REST poll failed (${restPath})`, e);
        }
      };

      pollSource();
      intervals.push(setInterval(pollSource, LIVE_UTILIZATION_REST_POLL_MS));
    });

    return () => {
      cancelled = true;
      intervals.forEach((id) => clearInterval(id));
    };
  }, [licenses, token]);

  const formatDate = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (isNaN(date)) return value;
    try {
      return new Intl.DateTimeFormat(undefined, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(date);
    } catch (e) {
      return value;
    }
  };

  const statusBadge = (status) => {
    const base = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium';
    switch (status) {
      case 'active':
      case 'validated':
        return <span className={`${base} bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300`}>Active</span>;
      case 'issued':
      case 'inactive':
        return <span className={`${base} bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300`}>Inactive</span>;
      case 'expired':
        return <span className={`${base} bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300`}>Expired</span>;
      case 'revoked':
        return <span className={`${base} bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300`}>Revoked</span>;
      default:
        return <span className={`${base} bg-gray-100 text-gray-700 dark:bg-gray-800/60 dark:text-gray-300`}>{status}</span>;
    }
  };

  const loadLicenses = async () => {
    setLoading(true);
    setError(null);
    try {
      const cfg = await fetchConfig();
      const baseUrl = cfg?.BACKEND_URL?.replace(/\/$/, '') || '';
      const licensesUrl = `${baseUrl}/api/v1/license${isAdmin ? '' : '/my/licenses'}`;
      const platformUrl = `${baseUrl}/api/v1/license/platform-license`;
      const utilizationUrl = `${baseUrl}/api/v1/license/utilization`;

      const possibleProductId = (typeof window !== 'undefined' && window?.config?.PRODUCT_ID) || cfg?.PRODUCT_ID || localStorage.getItem('PRODUCT_ID');

      const headers = {
        'Content-Type': 'application/json'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (possibleProductId) headers['x-product-id'] = `${possibleProductId}`;

      const [licensesResult, platformResult, utilizationResult] = await Promise.allSettled([
        fetch(licensesUrl, { headers }),
        fetch(platformUrl, { headers }),
        fetch(utilizationUrl, { headers }),
      ]);
      const res = licensesResult.status === 'fulfilled' ? licensesResult.value : null;
      const platformRes = platformResult.status === 'fulfilled' ? platformResult.value : null;
      const utilizationRes = utilizationResult.status === 'fulfilled' ? utilizationResult.value : null;

      if (!res || !res.ok) {
        const text = res ? await res.text() : '';
        throw new Error(text || `Request failed with ${res?.status || 'network error'}`);
      }
      const data = await res.json();
      setLicenses(Array.isArray(data?.licenses) ? data.licenses : []);

      if (utilizationRes?.ok) {
        const utilData = await utilizationRes.json();
        const map = {};
        (utilData?.utilization || []).forEach((item) => {
          map[item.license_id] = item;
        });
        setUtilizationMap(map);
      } else {
        setUtilizationMap({});
      }

      if (platformRes?.ok) {
        const platformData = await platformRes.json();
        setPlatformLicense(platformData?.license || null);
      } else {
        setPlatformLicense(null);
      }
    } catch (e) {
      console.error('Failed to load licenses', e);
      setError('Failed to load licenses. Please try again later.');
    } finally {
      setLoading(false);
    }
  };


  



  useEffect(() => {
    if (!licenses.length) return;

    const breached = licenses.some((lic) => {
      const eps = epsMap[lic.license_key.toLowerCase()];
      const status = getLicenseStatus(eps);

      return !!status;
    });

    setIsBreached(breached);

  }, [epsMap, licenses, setIsBreached]);



  useEffect(() => {
    if (!licenses.length) return;

    const now = new Date();
    let hasAlerts = false
    const alerts = licenses.reduce((acc, lic) => {
      const endDate = new Date(lic.end_date);
      const diffMs = endDate - now;
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      const supportBreach = getSupportBreachInfo(lic);

      if (diffDays <= 0) {
        acc.push({
          productId: lic.product_id,
          productName: lic.product_name ,
          type: "expired",
          isSupportExpired: supportBreach?.isSupportExpired || false
        });
        hasAlerts = true;
      }
      if (diffDays < 7) {
        acc.push({
          productId: lic.product_id,
          productName: lic.product_name,
          type: "expiring_soon",
          isSupportExpired: supportBreach?.isSupportExpired || false
        });
        hasAlerts = true;
      }
      if (supportBreach) {
        acc.push(supportBreach);
      }
      setIsExpired(hasAlerts)
      return acc;
    }, []);

    setLicenseAlerts(alerts);

  }, [licenses]);


  if (!isOpen) return null;

  
  


  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40 dark:bg-black/60" onClick={onClose} />
      <div className="absolute right-0 top-0 h-full w-full max-w-xl bg-white dark:bg-gray-950 border-l border-gray-200 dark:border-gray-800 shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Licenses</h2>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={loadLicenses} className="p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300" title="Refresh">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={onClose} className="p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300" title="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {loading && (
          <div className="flex-1 flex items-center justify-center text-gray-500 dark:text-gray-400">
            Loading...
          </div>
        )}

        {!loading && error && (
          <div className="p-4">
            <div className="flex items-start gap-3 rounded border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-900/20 p-3 text-sm text-red-700 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 mt-0.5" />
              <div>{error}</div>
            </div>
          </div>
        )}

        {!loading && !error && (
          <div className="flex-1 overflow-y-auto">
            {platformLicense && (
              <div className="p-4 border-b border-gray-200 dark:border-gray-800">
                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Platform License</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">License Key</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{platformLicense.license_key ?? '-'}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">Status</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{platformLicense.status ?? '-'}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">Start Date</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{formatDate(platformLicense.start_date)}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">End Date</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{formatDate(platformLicense.end_date)}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">Max admins</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{platformLicense.max_admins ?? '-'}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">Current admins</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{platformLicense.current_admins ?? '-'}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">Max users</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{platformLicense.max_users ?? '-'}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">Current users</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{platformLicense.current_users ?? '-'}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">Max assets</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{platformLicense.max_assets ?? '-'}</div>
                  </div>
                  <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                    <div className="text-gray-500 dark:text-gray-400">Current assets</div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">
                      {hasLicensedProduct(licenses, 7)
                        ? (getLiveCapacityOverrides(7, liveMetricsByProductId[7])?.max_enterprise_entities ?? "-")
                        : (platformLicense.current_assets ?? "-")}
                    </div>
                  </div>
                  
                </div>
              </div>
            )}
            {licenses.length === 0 ? (
              <div className="p-6 text-center text-gray-500 dark:text-gray-400">No licenses found.</div>
            ) : (
              <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                {licenses.map((lic) => {
                  const utilSnapshot = utilizationMap[lic.license_id];
                  const eps = epsMap[lic.license_key.toLowerCase()] || {};
                  const productName = (lic.product_name || '').toUpperCase();
                  const isSiemOrSyslog = productName === 'TBSIEM' || productName === 'TBSYSLOG';
                  const showEpsSection = isSiemOrSyslog && Object.keys(eps).length > 0;
                  const { featureRows } = getLicenseDetailRows(lic, utilSnapshot);
                  const capacityItems = getCapacityDisplayItems(lic, utilSnapshot, {
                    skipEpsStorage: showEpsSection,
                    liveMetrics: liveMetricsByProductId[lic.product_id] ?? null,
                  });
                  const licenseStatus = getLicenseStatus(eps);
                  const licenseMaxEPS = parseFloat(eps?.licenseMaxEPS || 0);
                  const licenseMaxStorage = parseFloat(eps?.licenseMaxStorageGB || 0);

                  const maxEPS = parseFloat(eps?.maxEPS || 0);
                  const maxStorage = parseFloat(eps?.maxStorageGB || 0);

                  const epsPercent = licenseMaxEPS
                    ? (maxEPS / licenseMaxEPS) * 100
                    : 0;

                  const storagePercent = licenseMaxStorage
                    ? (maxStorage / licenseMaxStorage) * 100
                    : 0;
                  const now = new Date();
                  const endDate = new Date(lic.end_date);
                  const diffMs = endDate - now;
                  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                  

                  const isExpired = diffDays <= 0;
                  const isExpiringSoon = diffDays > 0 && diffDays <= 7;

                  const getBarColor = (percent) => {
                    if (percent < 75) return "bg-green-500";
                    if (percent < 90) return "bg-orange-500";
                    if (percent <= 100) return "bg-red-500";
                    return "bg-red-700";
                  };

                  const getUsageTextColor = (percent) => {
                    if (percent < 75) return "text-green-600 dark:text-green-400";
                    if (percent < 90) return "text-orange-600 dark:text-orange-400";
                    if (percent <= 100) return "text-red-600 dark:text-red-400";
                    return "text-red-700 dark:text-red-500";
                  };
                  return (
                    <li key={lic.license_id} className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{lic.product_name || `Product ${lic.product_id}`}</span>
                            {statusBadge(lic.status)}
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            <span>Start: {formatDate(lic.start_date)}</span>
                            <span className="mx-2">•</span>
                            <span>End: {formatDate(lic.end_date)}</span>
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 break-all">
                            License Key: {lic.license_key}
                          </div>
                        </div>
                      </div>
                      {isExpired && (
                        <div className="mt-3 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">
                          <div className="font-semibold">
                            License has expired.
                          </div>
                          <div className="mt-1">
                            Please renew your license to restore uninterrupted service.
                          </div>
                        </div>
                      )}
                      {!isExpired && isExpiringSoon && (
                        <div className="mt-3 rounded border border-orange-300 bg-orange-50 p-3 text-sm text-orange-700">
                          <div className="font-semibold">
                            License expiring soon.
                          </div>
                          <div className="mt-1">
                            Expires in {diffDays} day{diffDays !== 1 && "s"}.
                            Renew now to avoid service interruption.
                          </div>
                        </div>
                      )}

                      {capacityItems.length > 0 && (
                        <div className="mt-3 rounded border border-gray-200 dark:border-gray-800 p-3">
                          <div className="text-xs font-semibold text-gray-900 dark:text-gray-100 mb-2">License Utilization</div>
                          <div className="space-y-3">
                            {capacityItems.map((item) => {
                              const percent = item.percent ?? (item.max > 0 ? (item.current / item.max) * 100 : 0);
                              return (
                                <div key={item.key}>
                                  <div className="flex justify-between text-xs mb-1">
                                    <span className="text-gray-500 dark:text-gray-400">{item.label}</span>
                                    <span className={`font-medium ${getUsageTextColor(percent)}`}>
                                      {percent.toFixed(1)}%
                                    </span>
                                  </div>
                                  <div className="w-full h-2 bg-gray-200 dark:bg-gray-800 rounded overflow-hidden mb-2">
                                    <div
                                      className={`h-full transition-all duration-500 ease-in-out ${getBarColor(percent)}`}
                                      style={{ width: `${Math.min(percent, 100)}%` }}
                                    />
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                                      <div className="text-gray-500 dark:text-gray-400">Maximum Value</div>
                                      <div className="font-medium text-gray-900 dark:text-gray-100">{item.max}</div>
                                    </div>
                                    <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                                      <div className="text-gray-500 dark:text-gray-400">{item.currentLabel || 'Current Value'}</div>
                                      <div className="font-medium text-gray-900 dark:text-gray-100">{item.current}</div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {featureRows.length > 0 && (
                        <div className="mt-3 rounded border border-gray-200 dark:border-gray-800 p-3">
                          <div className="text-xs font-semibold text-gray-900 dark:text-gray-100 mb-2">Licensed Features</div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            {featureRows.map((row) => (
                              <div key={row.key} className="rounded border border-gray-200 dark:border-gray-800 p-2">
                                <div className="text-gray-500">{row.label}</div>
                                <div className={`font-medium ${
                                  row.enabled
                                    ? 'text-green-600 dark:text-green-400'
                                    : 'text-gray-900 dark:text-gray-100'
                                }`}>
                                  {row.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* EPS SECTION */}
                      {
                        Object.keys(eps).length > 0 && (
                          <div className=" mt-3 rounded border border-gray-200 dark:border-gray-800 p-3">
                            <div className="flex items-center gap-2 mb-2">
                              {/* <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" /> */}
                              {/* <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                Events Per Second (EPS)
                              </h4> */}
                            </div>
                            {licenseMaxEPS > 0 && (
                              <div className="mb-3">
                                <div className="flex justify-between text-xs mb-1">
                                  <span className="text-gray-500 dark:text-gray-400">
                                    EPS Usage
                                  </span>
                                  <span className="font-medium text-gray-900 dark:text-gray-100">
                                    {epsPercent.toFixed(1)}%
                                  </span>
                                </div>

                                <div className="w-full h-2 bg-gray-200 dark:bg-gray-800 rounded overflow-hidden">
                                  <div
                                    className={`h-full transition-all duration-500 ease-in-out ${getBarColor(epsPercent)}`}
                                    style={{
                                      width: `${Math.min(epsPercent, 100)}%`
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                            {licenseMaxStorage > 0 && (
                              <div className="mb-3">
                                <div className="flex justify-between text-xs mb-1">
                                  <span className="text-gray-500 dark:text-gray-400">
                                    Storage Usage
                                  </span>
                                  <span className="font-medium text-gray-900 dark:text-gray-100">
                                    {storagePercent.toFixed(1)}%
                                  </span>
                                </div>
                                <div className="w-full h-2 bg-gray-200 dark:bg-gray-800 rounded overflow-hidden">
                                  <div
                                    className={`h-full transition-all duration-500 ease-in-out ${getBarColor(storagePercent)}`}
                                    style={{
                                      width: `${Math.min(storagePercent, 100)}%`
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                            <div className="grid grid-cols-3 gap-3 text-xs">
                              <div>
                                <div className="text-gray-500 dark:text-gray-400">Current EPS</div>
                                {
                                  eps?.currentEPS && (
                                    <div className="font-medium text-gray-900 dark:text-gray-100">
                                      {eps?.currentEPS || '-'}
                                    </div>
                                  )
                                }
                              </div>
                              {
                                eps?.licenseMaxEPS && (
                                  <div>
                                    <div className="text-gray-500 dark:text-gray-400">Licensed EPS</div>
                                    <div className="font-medium text-gray-900 dark:text-gray-100">
                                      {eps?.licenseMaxEPS || '-'}
                                    </div>
                                  </div>
                                )
                              }
                              <div>
                                <div className="text-gray-500 dark:text-gray-400">Maximum EPS Reached</div>
                                <div className={`font-medium ${getUsageTextColor(epsPercent)}`}>

                                  {eps?.maxEPS || '-'}
                                </div>
                              </div>
                              {
                                eps?.currentStorageGB && (
                                  <div>
                                    <div className="text-gray-500 dark:text-gray-400">Current Storage (GB)</div>
                                    <div className="font-medium text-gray-900 dark:text-gray-100">
                                      {eps?.currentStorageGB || '-'}
                                    </div>
                                  </div>
                                )
                              }
                              {
                                eps?.licenseMaxStorageGB && (
                                  <div>
                                    <div className="text-gray-500 dark:text-gray-400">Licensed Storage (GB)</div>
                                    <div className="font-medium text-gray-900 dark:text-gray-100">
                                      {eps?.licenseMaxStorageGB || '-'}
                                    </div>
                                  </div>
                                )
                              }
                              <div>
                                <div className="text-gray-500 dark:text-gray-400">Maximum Storage Reached (GB)</div>
                                <div className={`font-medium ${getUsageTextColor(storagePercent)}`}>
                                  {eps?.maxStorageGB || '-'}
                                </div>
                              </div>
                            </div>
                            {licenseStatus && (
                              <div className={`mt-3 rounded border p-3 text-xs ${licenseStatus.bgColor}`}>
                                <div className={`flex items-start gap-2 ${licenseStatus.textColor}`}>
                                  <AlertTriangle className="h-4 w-4 " />
                                  <div>
                                    <div className="font-semibold">
                                      {licenseStatus.message}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      }
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}


