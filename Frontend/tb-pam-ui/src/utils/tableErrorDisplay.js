import { parseErrorMessage } from './errorHandler';

const stripApiErrorPrefix = (text) =>
  String(text || '')
    .replace(/^api\s*error\s*:\s*/i, '')
    .trim();

/**
 * Map fetch/table errors to a compact, user-facing title + detail (no "API Error:" prefix).
 */
export const getTableErrorDisplay = (error) => {
  const status = error?.response?.status ?? error?.status;
  const code = error?.response?.data?.code ?? error?.code;
  const raw = stripApiErrorPrefix(parseErrorMessage(error, ''));
  const haystack = `${raw} ${code} ${error?.message || ''}`.toLowerCase();

  const pamSessionExpired =
    code === 'TOKEN_EXPIRED' ||
    code === 'INVALID_SESSION' ||
    code === 'SESSION_VALIDATION_FAILED' ||
    /token.?expired|invalid.?session|session.?validation/i.test(haystack);

  if (status === 401 && pamSessionExpired) {
    return {
      title: 'Session expired',
      detail: 'Sign in again to load this list.',
      tone: 'auth',
    };
  }

  if (status === 401 || code === 'IAM_UPSTREAM_UNAUTHORIZED') {
    return {
      title: 'IAM service error',
      detail: raw || 'Could not load roles or profiles from the identity service.',
      tone: 'warning',
    };
  }

  if (
    status === 403 ||
    /forbidden|access denied|permission denied|not permitted/i.test(haystack)
  ) {
    return {
      title: 'Access denied',
      detail: "You don't have permission to view this data.",
      tone: 'denied',
    };
  }

  if (status === 404) {
    return {
      title: 'Not found',
      detail: raw || 'This resource is not available.',
      tone: 'neutral',
    };
  }

  if (status >= 500) {
    return {
      title: 'Server error',
      detail: raw || 'Try again in a moment.',
      tone: 'danger',
    };
  }

  if (/network|failed to fetch|econnrefused|timeout/i.test(haystack)) {
    return {
      title: 'Connection problem',
      detail: 'Check your network and try again.',
      tone: 'warning',
    };
  }

  return {
    title: 'Unable to load data',
    detail: raw || 'Please refresh or try again later.',
    tone: 'neutral',
  };
};
