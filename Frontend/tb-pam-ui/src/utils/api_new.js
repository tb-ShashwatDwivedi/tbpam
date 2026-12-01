import { api } from '@tb/cybersio-platform-shared'
import {
  redirectToLoginAfterUnauthorized,
  shouldForceLogoutOnError,
} from './pamApiAuth';

const apiClient = api;

let pamAuthInterceptorInstalled = false;

const installPamAuthInterceptor = () => {
  if (pamAuthInterceptorInstalled || !apiClient?.interceptors?.response) return;
  pamAuthInterceptorInstalled = true;
  apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
      if (shouldForceLogoutOnError(error)) {
        void redirectToLoginAfterUnauthorized();
      }
      return Promise.reject(error);
    },
  );
};

installPamAuthInterceptor();

export const getBackendBaseUrl = () => localStorage.getItem('BACKEND_URL') || '';

const IAM_JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

/** IAM JWT for Authorization / `access_token` header — same sources as platform login. */
export const identityAccessToken = () => {
  try {
    for (const key of ['access_token', 'userJWT']) {
      const stored = localStorage.getItem(key);
      if (stored && IAM_JWT_RE.test(stored)) return stored;
    }
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined' && document.cookie) {
    const match = document.cookie.match(/(?:^|; )cybersio_access_token=([^;]*)/);
    if (match) {
      try {
        const fromCookie = decodeURIComponent(match[1]);
        if (fromCookie && IAM_JWT_RE.test(fromCookie)) return fromCookie;
      } catch {
        if (match[1] && IAM_JWT_RE.test(match[1])) return match[1];
      }
    }
  }
  return '';
};

/** IAM effective permissions — same as gateway `GET /v2/api/auth/me` (Bearer + cookies). */
export const fetchIamAuthMe = async () => {
  const base = getBackendBaseUrl();
  if (!base) return null;
  const token = identityAccessToken();
  const headers = { Accept: 'application/json, text/plain, */*' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${base.replace(/\/$/, '')}/v2/api/auth/me`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!response.ok) return null;
  return response.json();
};

/** Headers tbpam-backend authenticate() expects (see extractToken in authenticate.js). */
const pamRequestHeaders = (extra = {}) => {
  const headers = { ...extra };
  const accessToken = identityAccessToken();
  const pamToken = localStorage.getItem('pam_token');
  if (accessToken) {
    headers.access_token = accessToken;
    if (!headers.Authorization) headers.Authorization = `Bearer ${accessToken}`;
  }
  if (pamToken) {
    headers.tbpam_token = pamToken;
    headers['Guacamole-Token'] = pamToken;
    headers.pam_token = pamToken;
  }
  return headers;
};

const resolveUrl = (apiUrl) => `${getBackendBaseUrl()}${apiUrl}`;

export const getApiData = async (apiUrl, params = {}, options = {}) => {
    const accessToken = typeof options === 'string' ? options : options?.accessToken;
    const config = {
      params,
      withCredentials: true,
      ...(options?.signal && { signal: options.signal }),
      ...(options?.timeoutMs && { timeout: options.timeoutMs }),
      headers: pamRequestHeaders(
        accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      ),
    };

    const response = await apiClient.get(resolveUrl(apiUrl), config);

    return response.data;
  };
  

export const postApiData = async (apiUrl, data, options = {}) => {
    const response = await apiClient.post(resolveUrl(apiUrl), data, {
      headers: pamRequestHeaders(),
      withCredentials: true,
      ...(options.timeoutMs ? { timeout: options.timeoutMs } : {}),
      ...(options.signal && { signal: options.signal }),
    });
    return response.data;
}

export const putApiData = async (apiUrl, data) => {
    const response = await apiClient.put(resolveUrl(apiUrl), data, {
      headers: pamRequestHeaders(),
      withCredentials: true,
    });
    return response.data;
}

export const deleteApiData = async (apiUrl) => {
    const response = await apiClient.delete(resolveUrl(apiUrl), {
      headers: pamRequestHeaders(),
      withCredentials: true,
    });
    return response.data;
}

export const patchApiData = async (apiUrl, data) => {
    const response = await apiClient.patch(resolveUrl(apiUrl), data, {
      headers: pamRequestHeaders(),
      withCredentials: true,
    });
    return response.data;
}
