const FALLBACK_EMAIL_DOMAIN = 'tbpam.local';

export const buildFallbackEmail = (username) =>
  `${String(username || '').trim()}@${FALLBACK_EMAIL_DOMAIN}`;

export const isPlaceholderEmail = (email, username) => {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return true;
  return normalized === buildFallbackEmail(username).toLowerCase();
};

export const extractCybersioEmail = (lookupResult) => {
  if (!lookupResult || typeof lookupResult !== 'object') return '';
  return String(
    lookupResult.user?.email ||
      lookupResult.email ||
      lookupResult.data?.user?.email ||
      lookupResult.data?.email ||
      '',
  ).trim();
};

/**
 * Pick a single email for both systems.
 * A real address always wins over empty / username@tbpam.local.
 * If both sides have a real but different address, tbPAM (guacamole) wins
 * because that is what administrators edit in User Management.
 */
export const resolveCanonicalEmail = ({
  username,
  guacamoleEmail,
  cybersioEmail,
} = {}) => {
  const guacamole = String(guacamoleEmail || '').trim();
  const cybersio = String(cybersioEmail || '').trim();
  const guacamoleIsPlaceholder = isPlaceholderEmail(guacamole, username);
  const cybersioIsPlaceholder = isPlaceholderEmail(cybersio, username);

  if (!guacamoleIsPlaceholder) return guacamole;
  if (!cybersioIsPlaceholder) return cybersio;
  return guacamole || cybersio || '';
};
