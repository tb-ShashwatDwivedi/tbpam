import { getBackendAPI, api } from '@tb/cybersio-platform-shared';

export const NAC_NODE_HTTPS_PORT = 9005;

export function getAuthToken() {
  return localStorage.getItem('access_token') || localStorage.getItem('userJWT') || '';
}

/** SSE URL via platform BACKEND_URL from localStorage. */
export function buildBackendSseUrl(apiPath) {
  const backend = (localStorage.getItem('BACKEND_URL') || '').replace(/\/$/, '');
  if (!backend) throw new Error('BACKEND_URL is not configured');
  const base = `${backend}${apiPath}`;
  const token = getAuthToken();
  if (!token) return base;
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}token=${encodeURIComponent(token)}`;
}

/** SSE URL for a tbNAC node: https://{ip}:9005/v1/tbnac/... */
export function buildNacNodeSseUrl(ip, apiPath) {
  const host = String(ip ?? '').trim();
  if (!host) throw new Error('NAC cluster IP is required');
  const base = `https://${host}:${NAC_NODE_HTTPS_PORT}${apiPath}`;
  const token = getAuthToken();
  if (!token) return base;
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}token=${encodeURIComponent(token)}`;
}

/** Call a tbNAC node directly: https://{ip}:9005/v1/tbnac/... */
export const getNacNodeData = async (ip, apiPath, params = {}) => {
  const host = String(ip ?? '').trim();
  if (!host) throw new Error('NAC cluster IP is required');

  const base = `https://${host}:${NAC_NODE_HTTPS_PORT}`;
  const query = { ...params };
  const token = getAuthToken();
  if (token) query.token = token;

  const response = await api.get(`${base}${apiPath}`, { params: query });
  return response?.data?.data ?? response?.data ?? null;
};

/** True when pagination carries list meta (not an empty `{}` from dashboard APIs). */
function hasPaginationMeta(pagination) {
  if (pagination == null || typeof pagination !== 'object' || Array.isArray(pagination)) {
    return false;
  }
  return (
    pagination.page != null
    || pagination.limit != null
    || pagination.total != null
    || pagination.totalPages != null
    || pagination.offset != null
    || pagination.size != null
    || pagination.count != null
  );
}

export const getData = async (apiUrl, params = {}) => {
    const backend = await getBackendAPI();
    const response = await api.get(`${backend}${apiUrl}`, { params });
    const body = response?.data;
    if (!body) return null;
    // Keep full envelope when list pagination meta is present: { success, data, pagination }
    // Empty `pagination: {}` (common on SIEM dashboard endpoints) must not block unwrapping `data`.
    if (hasPaginationMeta(body.pagination)) {
      return body;
    }
    return body.data ?? body;
}

export const postData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.post(`${backend}${apiUrl}`, payload, { headers });
    return response?.data?.data ?? response?.data ?? null;
}

export const deleteData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.delete(`${backend}${apiUrl}`, { data: payload, headers });
    return response?.data?.data ?? response?.data ?? null;
}

export const putData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.put(`${backend}${apiUrl}`, payload, { headers });
    return response?.data?.data ?? response?.data ?? null;
}

export const patchData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.patch(`${backend}${apiUrl}`, payload, { headers });
    return response?.data?.data ?? response?.data ?? null;
}