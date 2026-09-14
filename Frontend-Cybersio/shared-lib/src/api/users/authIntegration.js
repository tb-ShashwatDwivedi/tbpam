import axios from "axios";
import { fetchConfig } from "../../config";

/**
 * Base URL for TB IAM / Keycloak SSO API routes (`/api/auth/sso/tbiam/...`).
 * Set `SSO_BACKEND_URL` in microfrontends.json to point at the gateway (e.g. https://192.168.0.182:9007).
 * Falls back to `BACKEND_URL` when unset.
 */
export function resolveSsoBackendUrl(configuration) {
  if (!configuration || typeof configuration !== "object") return "";
  const raw = configuration.SSO_BACKEND_URL || configuration.BACKEND_URL;
  return String(raw || "").replace(/\/$/, "");
}

/** Default OAuth redirect_uri: gateway `GET /api/auth/sso/tbiam/callback` (must match Keycloak valid redirect URIs). */
export function getDefaultTbiamOAuthRedirectUri(configuration) {
  const base = resolveSsoBackendUrl(configuration);
  if (!base) return "";
  return `${base}/api/auth/sso/tbiam/callback`;
}

/**
 * OAuth `redirect_uri` sent to `login-url` (must match gateway `IAM_REDIRECT_URI` / allowlist).
 * Priority: explicit override → `SSO_OAUTH_REDIRECT_URI` / `IAM_REDIRECT_URI` from microfrontends.json → default callback on SSO backend base.
 */
export function resolveTbiamOAuthRedirectUri(configuration, override) {
  if (override !== undefined && override !== null && String(override).trim() !== "") {
    return String(override).trim();
  }
  const fromMf =
    configuration?.SSO_OAUTH_REDIRECT_URI || configuration?.IAM_REDIRECT_URI;
  if (fromMf && String(fromMf).trim() !== "") {
    return String(fromMf).trim();
  }
  return getDefaultTbiamOAuthRedirectUri(configuration);
}

async function loadConfiguration() {
  return fetchConfig();
}

/**
 * Browser URL for Keycloak login (gateway MD: `redirectUrl` in JSON; also `authUrl` / `url`).
 *
 * @param {{ realm: string, redirectUri?: string }} args
 * @returns {Promise<{ authUrl: string, redirectUrl: string, clientId?: string, raw?: object }>}
 */
export async function getKeycloakSsoLoginRedirect({ realm, redirectUri }) {
  const configuration = await loadConfiguration();
  const base = resolveSsoBackendUrl(configuration);
  if (!base) {
    throw new Error("SSO_BACKEND_URL or BACKEND_URL is not configured");
  }

  const r = String(realm);
  const redirectForApi = resolveTbiamOAuthRedirectUri(configuration, redirectUri);

  let res;
  try {
    const params = { realm: r };
    if (redirectForApi) {
      params.redirect_uri = redirectForApi;
    }
    res = await axios.get(`${base}/api/auth/sso/tbiam/login-url`, { params });
  } catch (e) {
    if (e?.response?.status === 405) {
      const body = { realm: r };
      if (redirectForApi) {
        body.redirect_uri = redirectForApi;
      }
      res = await axios.post(`${base}/api/auth/sso/tbiam/login-url`, body, {
        headers: { "Content-Type": "application/json" },
      });
    } else {
      throw e;
    }
  }

  const data = res.data;
  const redirectTarget =
    data?.redirectUrl ||
    data?.redirect_url ||
    data?.authUrl ||
    data?.url ||
    data?.loginUrl ||
    data?.auth_url;
  if (!redirectTarget || typeof redirectTarget !== "string") {
    throw new Error("Missing redirect URL from TB IAM login-url response");
  }

  return {
    authUrl: redirectTarget,
    redirectUrl: redirectTarget,
    clientId: data?.clientId,
    raw: data,
  };
}

/**
 * Same as {@link getKeycloakSsoLoginRedirect}; returns `redirectUrl` / `authUrl` and optional `clientId`.
 */
export async function getKeycloakAuthUrl(params) {
  return getKeycloakSsoLoginRedirect(params);
}
