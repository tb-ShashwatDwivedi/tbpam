/**
 * Pick the Guacamole session string from a CyberSIO login payload.
 * Login returns tbpamresponse.authToken; some paths nest it or pass tbpamToken.
 */
export const resolvePamTokenFromLogin = (data) => {
  if (!data || typeof data !== 'object') return '';
  const fromResponse =
    data.tbpamresponse?.authToken ||
    data.tbpamresponse?.data?.authToken;
  if (typeof fromResponse === 'string' && fromResponse.trim()) {
    return fromResponse.trim();
  }
  if (typeof data.tbpamToken === 'string' && data.tbpamToken.trim()) {
    return data.tbpamToken.trim();
  }
  const nested = data.tbpamToken?.authToken;
  if (typeof nested === 'string' && nested.trim()) {
    return nested.trim();
  }
  return '';
};
