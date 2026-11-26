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

/** Headers tbpam-backend authenticate() expects (see extractToken in authenticate.js). */
const pamRequestHeaders = (extra = {}) => {
  const headers = { ...extra };
  const accessToken = localStorage.getItem('access_token');
  const pamToken = localStorage.getItem('pam_token');
  if (accessToken) {
    headers.access_token = accessToken;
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
      ...(options.timeoutMs ? { timeout: options.timeoutMs } : {}),
      ...(options.signal && { signal: options.signal }),
    });
    return response.data;
}

export const putApiData = async (apiUrl, data) => {
    const response = await apiClient.put(resolveUrl(apiUrl), data, {
      headers: pamRequestHeaders(),
    });
    return response.data;
}

export const deleteApiData = async (apiUrl) => {
    const response = await apiClient.delete(resolveUrl(apiUrl), {
      headers: pamRequestHeaders(),
    });
    return response.data;
}

export const patchApiData = async (apiUrl, data) => {
    const response = await apiClient.patch(resolveUrl(apiUrl), data, {
      headers: pamRequestHeaders(),
    });
    return response.data;
}
