/** Tailwind classes for HTTP status codes (2xx, 4xx, 5xx) */
export const statusCodeColors = {
  success: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300',
  clientError: 'bg-amber-100 text-amber-800 dark:bg-amber-900/20 dark:text-amber-300',
  serverError: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300',
  unknown: 'bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-400',
};

export function getStatusCodeClass(code) {
  if (code == null) return statusCodeColors.unknown;
  const n = Number(code);
  if (n >= 200 && n < 300) return statusCodeColors.success;
  if (n >= 400 && n < 500) return statusCodeColors.clientError;
  if (n >= 500) return statusCodeColors.serverError;
  return statusCodeColors.unknown;
}

/** Tailwind classes for HTTP method badges */
export const methodColors = {
  GET: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300',
  POST: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300',
  PUT: 'bg-amber-100 text-amber-800 dark:bg-amber-900/20 dark:text-amber-300',
  PATCH: 'bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-300',
  DELETE: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300',
};

export function getMethodClass(method) {
  return methodColors[(method || '').toUpperCase()] || statusCodeColors.unknown;
}
