import axios from 'axios';
import { getToken } from './getToken';
import Swal from 'sweetalert2';
import { getBackendAPI } from '../config/getBackendAPI';
import {
    isBackendConnectionError,
    replaceUrlOrigin,
} from '../config/resolveHaUrl';
import { waitUntilSessionHydrated } from './sessionHydrationGate';

// Create axios instance with default configuration
const isPam = localStorage.getItem("isPam");
const api = axios.create({
    // Note: baseURL should be a string; callers typically pass absolute URLs using getBackendAPI
    // Generous default for slow LAN / Keycloak-adjacent APIs (avoids premature ECONNABORTED)
    timeout: 120000,
    headers: isPam ? {
        // 'tbpam_token': localStorage.getItem('access_token') || '',
        'Content-Type': 'application/json',
    } : {
        'Content-Type': 'application/json',
    }
});

// --- Centralized Refresh Token Handling ---
let isRefreshing = false;
let failedQueue = [];
let logoutRedirectInProgress = false;

const processQueue = (error, token = null) => {
    failedQueue.forEach(p => {
        if (error) p.reject(error); else p.resolve(token);
    });
    failedQueue = [];
};

const getAccessTokenLocal = () => {
    try {
        return localStorage.getItem('access_token') || localStorage.getItem('userJWT');
    } catch (_) { return null; }
};

const getRefreshTokenLocal = () => {
    try {
        return localStorage.getItem('refresh_token');
    } catch (_) { return null; }
};

const isValidPamToken = (value) => {
    if (value == null || typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed) return false;
    const normalized = trimmed.toLowerCase();
    return normalized !== 'undefined' && normalized !== 'null';
};

const getPamTokenLocal = () => {
    try {
        const raw = localStorage.getItem('pam_token');
        return isValidPamToken(raw) ? raw.trim() : null;
    } catch (_) { return null; }
};

const clearAuthStorage = () => {
    const authKeys = [
        'access_token',
        'userJWT',
        'refresh_token',
        'pam_token',
        'BACKEND_URL',
        'PAM_LUNA_URL',
        'isAdmin',
        'user_info',
        'user_profile',
        'board',
        'keycloakAccessToken',
        'keycloakRefreshToken',
        'keycloak_id_token',
    ];
    try {
        authKeys.forEach((key) => localStorage.removeItem(key));
    } catch (_) { }
    try {
        authKeys.forEach((key) => sessionStorage.removeItem(key));
    } catch (_) { }
};

const forceLogoutRedirect = () => {
    clearAuthStorage();
    window.dispatchEvent(new Event('tb:force-logout'));
    if (logoutRedirectInProgress) return;
    logoutRedirectInProgress = true;
    window.location.assign('/login');
};

const refreshToken = async () => {
    const currentToken = getAccessTokenLocal();
    const refreshTok = getRefreshTokenLocal();
    if (!currentToken || !refreshTok) throw new Error('Missing tokens for refresh');

    const backend = await getBackendAPI();
    const url = `${backend.replace(/\/$/, '')}/api/auth/refresh-token`;
    const res = await axios.post(url, { token: refreshTok }, {
        headers: {
            'Authorization': `Bearer ${currentToken}`,
            'Content-Type': 'application/json'
        }
    });
    const newToken = res?.data?.token;
    const newRefresh = res?.data?.refreshToken;
    if (!newToken || !newRefresh) throw new Error('Invalid refresh response');
    try {
        localStorage.setItem('access_token', newToken);
        localStorage.setItem('userJWT', newToken);
        localStorage.setItem('refresh_token', newRefresh);
    } catch (_) { }
    return newToken;
};

const isKeycloakSessionExpiredResponse = (error) => {
    const status = error?.response?.status;
    const data = error?.response?.data || {};
    if (status !== 401) return false;

    return (
        data?.code === 'KEYCLOAK_SESSION_EXPIRED' ||
        data?.sessionExpired === true ||
        data?.code === 'KEYCLOAK_TOKEN_REQUIRED'
    );
};



// Enhanced error handling function with network error detection
const handleApiError = (error) => {
    let errorMessage = 'An unexpected error occurred';
    let errorTitle = 'Error';
    let isNetworkError = false;

    console.log('Error details:', {
        code: error.code,
        message: error.message,
        status: error.response?.status,
        response: error.response
    });

    // Check for network connectivity issues
    if (!navigator.onLine) {
        errorTitle = 'No Internet Connection';
        errorMessage = 'Please check your internet connection and try again.';
        isNetworkError = true;
    }
    // Backend completely down scenarios
    else if (error.code === 'ERR_NETWORK') {
        errorTitle = 'Server Unreachable';
        errorMessage = 'Server Unreachable';
        isNetworkError = true;
    }
    else if (error.code === 'ERR_CONNECTION_REFUSED') {
        errorTitle = 'Server Not Responding';
        errorMessage = 'Server Not Responding.';
        isNetworkError = true;
    }
    else if (error.code === 'ERR_NAME_NOT_RESOLVED') {
        errorTitle = 'Server Address Not Found';
        errorMessage = 'Unable to resolve the server address. Please check your network connection.';
        isNetworkError = true;
    }
    else if (error.code === 'ERR_INTERNET_DISCONNECTED') {
        errorTitle = 'No Internet Connection';
        errorMessage = 'No Internet Connection.';
        isNetworkError = true;
    }
    else if (error.code === 'ECONNABORTED' || error.name === 'AbortError') {
        errorTitle = 'Request Timeout';
        errorMessage = 'Request Timeout . Please try again later.';
        isNetworkError = true;
    }
    else if (error.response?.status === 0) {
        // Status 0 usually means network error or CORS issue
        errorTitle = 'Server Unreachable';
        errorMessage = 'Unable to reach the server.';
        isNetworkError = true;
    }
    else if (error.response?.status === 401) {
        errorTitle = 'Authentication Error';
        errorMessage = 'Your session has expired. Please log in again.';
        // Redirect to login page
        forceLogoutRedirect();
    }
    else if (error.response?.status === 403) {
        errorTitle = 'Access Denied';
        errorMessage = 'You do not have permission to access this resource.';
    }
    else if (error.response?.status === 404) {
        errorTitle = 'Not Found';
        errorMessage = 'The requested resource was not found.';
    }
    else if (error.response?.status === 413) {
        errorTitle = 'Request Too Large';
        errorMessage = 'The request is too large. Please reduce the data range or filters.';
    }
    else if (error.response?.status >= 500) {
        errorTitle = 'Server Error';
        errorMessage = 'Server unavailable.';
    }
    else if (error.message) {
        errorMessage = error.message;
    }

    // Show error toast if not a silent request
    if (error.config?.showErrorMessage !== false) {
        Swal.fire({
            text: errorMessage,
            icon: 'error',
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 5000,
            timerProgressBar: true,
            background: '#fff',
            customClass: {
                popup: 'swal2-toast'
            },
            width: 'auto',
            padding: '0.5rem 1rem'
        });
    }

    console.error('API Error:', {
        url: error.config?.url,
        status: error.response?.status,
        code: error.code,
        message: errorMessage,
        requestId: error.config?.requestId,
        isNetworkError
    });
};

// Network status monitoring
const setupNetworkMonitoring = () => {
    // Monitor online/offline status
    window.addEventListener('online', () => {
        console.log('Internet connection restored');
        // Reset network error count when connection is restored
        // Note: requestQueue was removed, so we just log the event
    });

    window.addEventListener('offline', () => {
        console.log('Internet connection lost');
        Swal.fire({
            text: 'No internet connection. Please check your connection.',
            icon: 'error',
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 5000,
            timerProgressBar: true,
            background: '#fff',
            customClass: {
                popup: 'swal2-toast'
            },
            width: 'auto',
            padding: '0.5rem 1rem'
        });
    });
};

// Initialize network monitoring
setupNetworkMonitoring();

// Request interceptor
api.interceptors.request.use(
    async (config) => {
        await waitUntilSessionHydrated(config);

        // Check if user is online before making request
        if (!navigator.onLine) {
            const error = new Error('No internet connection');
            error.code = 'ERR_NETWORK';
            error.config = config;
            // handleApiError(error);
            return Promise.reject(error);
        }

        // Add loading indicator for requests (except for silent requests)
        // if (config.showLoading !== false) {
        //     console.log('Request started:', config.url);
        // }

        // Add request timestamp for tracking
        config.metadata = { startTime: new Date() };

        // Add authorization token if available
        const token = getToken() || getAccessTokenLocal();
        // console.log("token " , token);

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        // Add pam_token header if present
        try {
            const pamToken = getPamTokenLocal();
            if (pamToken) {
                config.headers['tbpam_token'] = pamToken;
            }
        } catch (_) { }

        // Add request ID for tracking
        config.requestId = Math.random().toString(36).substr(2, 9);

        return config;
    },
    (error) => {
        console.error('Request interceptor error:', error);
        return Promise.reject(error);
    }
);

// Response interceptor
api.interceptors.response.use(
    (response) => {
        // Calculate request duration
        const duration = new Date() - response.config.metadata.startTime;
        return response;
    },
    async (error) => {
        console.log("error", error)
        // Calculate request duration for errors too
        if (error.config?.metadata) {
            const duration = new Date() - error.config.metadata.startTime;
            console.log(`Request failed after ${duration}ms:`, error.config.url);
        }
        const originalRequest = error.config || {};
        if (isKeycloakSessionExpiredResponse(error)) {
            processQueue(error, null);
            isRefreshing = false;
            forceLogoutRedirect();
            return Promise.reject(error);
        }

        // 401 handling with single refresh + queued retries
        if (error.response?.status === 401 && !originalRequest._retry) {
            if (getPamTokenLocal()) {
                processQueue(error, null);
                isRefreshing = false;
                forceLogoutRedirect();
                return Promise.reject(error);
            }

            if (isRefreshing) {``
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                }).then((newToken) => {
                    originalRequest.headers = originalRequest.headers || {};
                    originalRequest.headers.Authorization = `Bearer ${newToken}`;
                    return api(originalRequest);
                }).catch((err) => Promise.reject(err));
            }

            originalRequest._retry = true;
            isRefreshing = true;
            try {
                const newToken = await refreshToken();
                processQueue(null, newToken);
                originalRequest.headers = originalRequest.headers || {};
                originalRequest.headers.Authorization = `Bearer ${newToken}`;
                return api(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError, null);
                forceLogoutRedirect();
                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }

        if (
            isBackendConnectionError(error) &&
            !originalRequest._haRetry &&
            originalRequest.url
        ) {
            const previousBackend = localStorage.getItem('BACKEND_URL') || '';
            originalRequest._haRetry = true;

            try {
                const nextBackend = await getBackendAPI(true);
                if (nextBackend && nextBackend !== previousBackend) {
                    originalRequest.url = replaceUrlOrigin(
                        originalRequest.url,
                        previousBackend,
                        nextBackend
                    );
                    return api(originalRequest);
                }
            } catch (retryError) {
                console.error('Backend HA failover failed:', retryError);
            }
        }

        return Promise.reject(error);
    }
);

// Progress tracking helper
const addProgressTracking = (config, onProgress) => {
    if (onProgress && (config.responseType === 'blob' || config.method === 'GET')) {
        config.onDownloadProgress = (progressEvent) => {
            if (progressEvent.total) {
                const percentCompleted = Math.round(
                    (progressEvent.loaded * 100) / progressEvent.total
                );
                onProgress(percentCompleted);
            }
        };
    }
    return config;
};

const addUploadProgressTracking = (config, onProgress) => {
    if (onProgress && config.method === 'POST') {
        config.onUploadProgress = (progressEvent) => {
            if (progressEvent.total) {
                const percentCompleted = Math.round(
                    (progressEvent.loaded * 100) / progressEvent.total
                );
                onProgress(percentCompleted);
            }
        };
    }
    return config;
};

// API Helper functions
export const apiHelper = {
    // GET request
    async get(url, params = {}, config = {}) {
        const requestConfig = {
            method: 'GET',
            url,
            params,
            ...config
        };

        return api(requestConfig);
    },

    // POST request
    async post(url, data = {}, config = {}) {
        const requestConfig = {
            method: 'POST',
            url,
            data,
            ...config
        };

        return api(requestConfig);
    },

    // PUT request
    async put(url, data = {}, config = {}) {
        const requestConfig = {
            method: 'PUT',
            url,
            data,
            ...config
        };

        return api(requestConfig);
    },

    // DELETE request
    async delete(url, config = {}) {
        const requestConfig = {
            method: 'DELETE',
            url,
            ...config
        };

        return api(requestConfig);
    },

    // PATCH request
    async patch(url, data = {}, config = {}) {
        const requestConfig = {
            method: 'PATCH',
            url,
            data,
            ...config
        };

        return api(requestConfig);
    },

    // Download file with progress
    async downloadFile(url, params = {}, onProgress = null) {
        const requestConfig = {
            method: 'GET',
            url,
            params,
            responseType: 'blob',
            showLoading: false,
            showErrorMessage: false
        };

        if (onProgress) {
            addProgressTracking(requestConfig, onProgress);
        }

        try {
            const response = await api(requestConfig);
            return response;
        } catch (error) {
            console.error('Download failed:', error);
            throw error;
        }
    },

    // Upload file with progress
    async uploadFile(url, file, onProgress = null) {
        const formData = new FormData();
        formData.append('file', file);

        const requestConfig = {
            method: 'POST',
            url,
            data: formData,
            headers: {
                'Content-Type': 'multipart/form-data',
            }
        };

        if (onProgress) {
            addUploadProgressTracking(requestConfig, onProgress);
        }

        return api(requestConfig);
    },

    // Silent request (no error messages)
    async silentRequest(method, url, data = null, params = null) {
        const requestConfig = {
            method,
            url,
            showErrorMessage: false,
            showLoading: false
        };

        if (data) requestConfig.data = data;
        if (params) requestConfig.params = params;

        return api(requestConfig);
    },

    // Request with custom timeout
    async requestWithTimeout(method, url, timeout = 60000, data = null, params = null) {
        const requestConfig = {
            method,
            url,
            timeout,
            ...(data && { data }),
            ...(params && { params })
        };

        return api(requestConfig);
    },

    // Cancel all pending requests (placeholder - axios doesn't have built-in cancellation)
    cancelAllRequests() {
        console.log('Request cancellation not implemented in this version');
    },

    // Get queue status (placeholder)
    getQueueStatus() {
        return {
            pendingCount: 0,
            maxConcurrent: 5
        };
    },

    // Check if backend is reachable
    async checkBackendHealth() {
        try {
            await this.silentRequest('GET', '/health');
            return true;
        } catch (error) {
            return false;
        }
    },

    // Get network status
    getNetworkStatus() {
        return {
            isOnline: navigator.onLine
        };
    }
};

// Export individual functions for convenience
export const {
    get,
    post,
    put,
    delete: del,
    patch,
    downloadFile,
    uploadFile,
    silentRequest,
    requestWithTimeout,
    cancelAllRequests,
    getQueueStatus,
    checkBackendHealth,
    getNetworkStatus
} = apiHelper;

// Export the configured axios instance
export default api;

// Helper functions for toast notifications
export const showSuccessToast = (message = 'Operation completed successfully.') => {
    Swal.fire({
        text: message,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3000,
        timerProgressBar: true,
        background: '#fff',
        customClass: {
            popup: 'swal2-toast'
        },
        width: 'auto',
        padding: '0.5rem 1rem'
    });
};

export const showErrorToast = (message = 'Something went wrong.') => {
    Swal.fire({
        text: message,
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 5000,
        timerProgressBar: true,
        background: '#fff',
        customClass: {
            popup: 'swal2-toast'
        },
        width: 'auto',
        padding: '0.5rem 1rem'
    });
};

export const showInfoToast = (message = 'Please note this information.') => {
    Swal.fire({
        text: message,
        icon: 'info',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 4000,
        timerProgressBar: true,
        background: '#fff',
        customClass: {
            popup: 'swal2-toast'
        },
        width: 'auto',
        padding: '0.5rem 1rem'
    });
};

export const showWarningToast = (message = 'Please be careful.') => {
    Swal.fire({
        text: message,
        icon: 'warning',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 4000,
        timerProgressBar: true,
        background: '#fff',
        customClass: {
            popup: 'swal2-toast'
        },
        width: 'auto',
        padding: '0.5rem 1rem'
    });
}; 