import React, { useEffect, useMemo, useState } from 'react';
import { X, RefreshCw, AlertTriangle, CheckCircle2, Clock, Ban, Shield } from 'lucide-react';
import { fetchConfig } from '../../../config';
import { useUser } from '../contexts/UserContext';

export default function LicensePanel({ isOpen, onClose, epsData, maxEps }) {
  const { isAdmin } = useUser();
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const token = useMemo(() => localStorage.getItem('access_token') || '', []);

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
        hour12: true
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
        return <span className={`${base} bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300`}>Issued</span>;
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
      const endpoint = isAdmin ? '/api/v1/license/' : '/api/v1/license/my/licenses';
      const url = `${baseUrl}${endpoint}`;

      const possibleProductId = (typeof window !== 'undefined' && window?.config?.PRODUCT_ID) || cfg?.PRODUCT_ID || localStorage.getItem('PRODUCT_ID');

      const headers = {
        'Content-Type': 'application/json'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (possibleProductId) headers['x-product-id'] = `${possibleProductId}`;

      const res = await fetch(url, { headers });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Request failed with ${res.status}`);
      }
      const data = await res.json();
      setLicenses(Array.isArray(data?.licenses) ? data.licenses : []);
    } catch (e) {
      console.error('Failed to load licenses', e);
      setError('Failed to load licenses. Please try again later.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (isOpen) {
      loadLicenses();
    }
  }, [isOpen]);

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
            {licenses.length === 0 ? (
              <div className="p-6 text-center text-gray-500 dark:text-gray-400">No licenses found.</div>
            ) : (
              <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                {licenses.map((lic) => (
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
                          Key: {lic.license_key}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                        <div className="text-gray-500 dark:text-gray-400">Max users</div>
                        <div className="font-medium text-gray-900 dark:text-gray-100">{lic.max_users ?? '-'}</div>
                      </div>
                      <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                        <div className="text-gray-500 dark:text-gray-400">Max assets</div>
                        <div className="font-medium text-gray-900 dark:text-gray-100">{lic.max_assets ?? '-'}</div>
                      </div>
                      <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                        <div className="text-gray-500 dark:text-gray-400">Asset scope</div>
                        <div className="font-medium text-gray-900 dark:text-gray-100">{lic.asset_scope || '-'}</div>
                      </div>
                      <div className="rounded border border-gray-200 dark:border-gray-800 p-2">
                        <div className="text-gray-500 dark:text-gray-400">Enforcement</div>
                        <div className="font-medium text-gray-900 dark:text-gray-100">{lic.enforcement_mode || '-'}</div>
                      </div>
                      <div className="rounded border border-gray-200 dark:border-gray-800 p-2 col-span-2">
                        <div className="text-gray-500 dark:text-gray-400">Tier</div>
                        <div className="font-medium text-gray-900 dark:text-gray-100">{lic?.metadata?.tier || '-'}</div>
                      </div>
                    </div>
                    {/* EPS SECTION */}

                    <div className=" mt-3 rounded border border-gray-200 dark:border-gray-800 p-3">
                      <div className="flex items-center gap-2 mb-2">
                        {/* <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" /> */}
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          Events Per Second (EPS)
                        </h4>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div>
                          <div className="text-gray-500 dark:text-gray-400">Current EPS</div>
                          <div
                            className={`font-medium ${epsData?.breached
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-gray-900 dark:text-gray-100'
                              }`}
                          >
                            {epsData?.currentEPS || '-'}
                          </div>
                        </div>

                        <div>
                          <div className="text-gray-500 dark:text-gray-400">Licensed EPS</div>
                          <div className="font-medium text-gray-900 dark:text-gray-100">
                            {epsData?.licensedEPS || '-'}
                          </div>
                        </div>

                        <div>
                          <div className="text-gray-500 dark:text-gray-400">Maximum EPS Reached</div>
                          <div className="font-medium text-gray-900 dark:text-gray-100">
                            {maxEps || '-'}
                          </div>
                        </div>
                      </div>

                      {/* BREACH INFO */}
                      {epsData && epsData?.breached && (
                        <div className="mt-3 rounded bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-2 text-xs">
                          <div className="flex items-start gap-2 text-red-700 dark:text-red-300">
                            <Ban className="h-4 w-4 mt-0.5" />
                            <div>
                              <div className="font-medium">
                                Maximum EPS breached
                              </div>
                              <div className="mt-0.5">
                                Peak at: {formatDate(epsData.peakTime)}
                              </div>

                              <div className="mt-1 text-red-600 dark:text-red-400">
                                Please renew or upgrade your license to avoid data loss.
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>


                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}


