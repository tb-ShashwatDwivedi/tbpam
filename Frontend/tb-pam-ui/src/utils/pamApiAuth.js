import { clearUserSystemPermissions } from './userPermissions';

/** Same IAM API family as `userPermissions` → `/v2/api/auth/me`. */
export const CYBERSIO_AUTH_LOGOUT = '/v2/api/auth/logout';

let logoutInProgress = false;

const getIamBaseUrl = () => {
  try {
    return (localStorage.getItem('BACKEND_URL') || '').replace(/\/$/, '');
  } catch {
    return '';
  }
};

/** Server-side IAM logout (HttpOnly cookies); matches Cybersio platform logout. */
export const callCybersioLogoutApi = async () => {
  const base = getIamBaseUrl();
  if (!base) return;
  const url = `${base}${CYBERSIO_AUTH_LOGOUT}`;
  await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
};

const LOGOUT_API_WAIT_MS = 4000;

const waitForLogoutApi = () =>
  Promise.race([
    callCybersioLogoutApi().catch(() => {}),
    new Promise((resolve) => {
      setTimeout(resolve, LOGOUT_API_WAIT_MS);
    }),
  ]);

const PAM_STORAGE_KEYS = [
  'pam_token',
  'access_token',
  'user_info',
  'userJWT',
  'userId',
  'username',
  'email',
  'role',
  'lastLogin',
  'BACKEND_URL',
];

/** Clear auth cookies for the current host and parent domain when possible. */
const clearAuthCookies = () => {
  if (typeof document === 'undefined') return;
  const host = window.location.hostname;
  const parts = host.split('.');
  const domains = ['', host];
  if (parts.length > 1) {
    domains.push('.' + parts.slice(-2).join('.'));
  }
  const paths = ['/', '/pam', '/v1', '/v2'];

  const raw = document.cookie || '';
  const names = raw
    .split(';')
    .map((c) => c.split('=')[0].trim())
    .filter(Boolean);

  names.forEach((name) => {
    domains.forEach((domain) => {
      paths.forEach((path) => {
        const base = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=${path}`;
        document.cookie = base;
        if (domain) document.cookie = `${base};domain=${domain}`;
      });
    });
  });
};

export const isPamApiRequest = (config) => {
  const url = String(config?.url || config?.baseURL || '');
  if (/\/v2\/api\/auth\/logout/i.test(url)) return false;
  return /\/v1\/tbpam(\/|$|\?)/i.test(url) || /\/v2\/api\/auth\//i.test(url);
};

export const isUnauthorizedError = (error) => {
  const status = error?.response?.status ?? error?.status;
  return status === 401;
};

/** Full client auth wipe before returning to Cybersio login. */
export const clearPamAuthStorage = () => {
  PAM_STORAGE_KEYS.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  });
  try {
    sessionStorage.clear();
  } catch {
    /* ignore */
  }
  clearUserSystemPermissions();
  clearAuthCookies();
};

export const resolvePlatformLoginUrl = () => {
  if (typeof window === 'undefined') return '/login';
  const cfg = window.config || {};
  const configured = cfg.LOGIN_URL || cfg.REACT_APP_LOGIN_URL;
  if (configured) {
    if (/^https?:\/\//i.test(configured)) return configured;
    const path = configured.startsWith('/') ? configured : `/${configured}`;
    return `${window.location.origin}${path}`;
  }
  return `${window.location.origin}/login`;
};

export const redirectToLoginAfterUnauthorized = async () => {
  if (logoutInProgress || typeof window === 'undefined') return;
  logoutInProgress = true;
  await waitForLogoutApi();
  clearPamAuthStorage();
  const loginUrl = resolvePlatformLoginUrl();
  try {
    localStorage.setItem('cybersio-pam-logout', String(Date.now()));
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(
      new CustomEvent('cybersio:session-expired', { detail: { status: 401, url: loginUrl } }),
    );
  } catch {
    /* shell may not listen */
  }
  (window.top || window).location.replace(loginUrl);
};

const PAM_SESSION_EXPIRED_CODES = new Set([
  'TOKEN_EXPIRED',
  'INVALID_SESSION',
  'SESSION_VALIDATION_FAILED',
]);

export const isPamSessionExpiredError = (error) => {
  if (!isUnauthorizedError(error)) return false;
  const data = error?.response?.data;
  const code = data?.code;
  if (code && PAM_SESSION_EXPIRED_CODES.has(code)) return true;
  const text = `${data?.message || ''} ${data?.code || ''}`.toLowerCase();
  return /token.?expired|invalid.?session|session.?validation/i.test(text);
};

export const shouldForceLogoutOnError = (error) => {
  if (!isPamSessionExpiredError(error)) return false;
  const config = error?.config || error?.response?.config;
  return isPamApiRequest(config);
};