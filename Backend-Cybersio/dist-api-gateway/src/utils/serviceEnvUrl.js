/**
 * Normalize service base URLs from env: a single URL, a JSON array of URLs (first wins),
 * or values wrapped in extra quotes from dotenv.
 */
function parseServiceBaseUrl(raw, fallback) {
  if (raw == null || String(raw).trim() === '') {
    return fallback;
  }
  let s = String(raw).trim();
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith('[')) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr) && arr.length > 0 && arr[0]) {
        return String(arr[0])
          .trim()
          .replace(/\/$/, '');
      }
    } catch (e) {
      // fall through
    }
  }
  return s.replace(/\/$/, '');
}

module.exports = { parseServiceBaseUrl };
