/**
 * Decode secrets stored in .env with a `b64:` prefix (base64-encoded UTF-8).
 * Plain values without the prefix are returned as-is for backward compatibility.
 */
export const decodeEnvSecret = (value) => {
  if (value == null || value === '') {
    return '';
  }

  let normalized = String(value).trim();
  if (
    (normalized.startsWith("'") && normalized.endsWith("'"))
    || (normalized.startsWith('"') && normalized.endsWith('"'))
  ) {
    normalized = normalized.slice(1, -1).trim();
  }

  if (!normalized.startsWith('b64:')) {
    return normalized;
  }

  const encoded = normalized.slice(4);
  if (!encoded) {
    return '';
  }

  return Buffer.from(encoded, 'base64').toString('utf8');
};

/**
 * Encode a secret for .env storage (CLI helper output format).
 */
export const encodeEnvSecret = (value) => {
  if (value == null || value === '') {
    return '';
  }
  return `b64:${Buffer.from(String(value), 'utf8').toString('base64')}`;
};
