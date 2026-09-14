import axios from "axios";
import { fetchConfig } from "../../config";
import { resolvePamTokenFromLogin } from "../../helper/pamLoginToken";
import {
  resolveSsoBackendUrl,
  getKeycloakSsoLoginRedirect,
} from "./authIntegration";

const fetchConfiguration = async () => {
  try {
    const configData = await fetchConfig();
    return configData;
  } catch (error) {
    console.error("Failed to load config", error);
    return {};
  }
};

export function decodeJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const normalized = payload.padEnd(
      payload.length + ((4 - (payload.length % 4)) % 4),
      "="
    );
    return JSON.parse(atob(normalized));
  } catch {
    return null;
  }
}

/** Realm + client roles from Keycloak access / id token (source of truth for API checks). */
export function collectTbiamRolesFromKeycloakToken() {
  const token =
    (typeof localStorage !== "undefined" &&
      (localStorage.getItem("keycloakAccessToken") ||
        localStorage.getItem("keycloak_id_token"))) ||
    "";
  const payload = decodeJwtPayload(token);
  if (!payload) return [];

  const realm = Array.isArray(payload.realm_access?.roles)
    ? payload.realm_access.roles
    : [];
  const client = Object.values(payload.resource_access || {}).flatMap((entry) =>
    Array.isArray(entry?.roles) ? entry.roles : []
  );
  return [...realm, ...client];
}

/** Merge Keycloak / IAM role arrays on the user object, session, and JWT. */
export function collectTbiamRoles(user) {
  const out = new Set();
  const add = (arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach((r) => {
      if (r != null && r !== "") out.add(String(r));
    });
  };

  if (user && typeof user === "object") {
    add(user.keycloak_realm_roles);
    add(user.keycloak_client_roles);
    add(user.iam_roles);
    add(user.roles);
  }

  add(collectTbiamRolesFromKeycloakToken());
  return [...out];
}

/** Read user_info from localStorage (if present). */
export function readStoredUserInfo() {
  try {
    const raw = localStorage.getItem("user_info");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Merge JWT + stored roles into user_info so UI and API headers stay aligned with Keycloak.
 */
export function syncTbiamSessionRoles(extraRoles = []) {
  const stored = readStoredUserInfo() || {};
  const merged = {
    ...stored,
    keycloak_realm_roles: [
      ...collectTbiamRolesFromKeycloakToken(),
      ...(stored.keycloak_realm_roles || []),
      ...(Array.isArray(extraRoles) ? extraRoles : []),
    ],
  };
  const enriched = enrichUserWithTbiamRoles(merged);
  try {
    localStorage.setItem("user_info", JSON.stringify(enriched));
  } catch {
    /* ignore */
  }
  return enriched;
}

/**
 * Canonical TB IAM role key: lowercase, hyphens only.
 * Legacy Keycloak names like `tbiam_manager_1` become `tbiam-manager-1`.
 */
export function normalizeTbiamRoleKey(role) {
  return String(role ?? "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
}

/** `tbiam-manager`, `tbiam-manager-1`, `tbiam-manager-2`, etc. */
export function isTbiamManagerRoleName(role) {
  const key = normalizeTbiamRoleKey(role);
  return key === "tbiam-manager" || key.startsWith("tbiam-manager-");
}

/** `tbiam-user`, `tbiam-user-1`, `tbiam-user-2`, etc. */
export function isTbiamUserRoleName(role) {
  const key = normalizeTbiamRoleKey(role);
  return key === "tbiam-user" || key.startsWith("tbiam-user-");
}

/** Team index from numbered roles (`tbiam-manager-1` → `1`), or null if not numbered. */
export function getTbiamRoleTeamIndex(role) {
  const key = normalizeTbiamRoleKey(role);
  const match = key.match(/^(?:tbiam-manager|tbiam-user)-(\d+)$/);
  return match ? match[1] : null;
}

/** Primary manager realm role (`tbiam-manager-1`, …) in canonical hyphen form. */
export function getPrimaryTbiamManagerRole(user) {
  const roles = collectTbiamRoles(user).map(normalizeTbiamRoleKey);
  const numbered = roles
    .filter((r) => /^tbiam-manager-\d+$/.test(r))
    .sort((a, b) => {
      const na = Number(a.split("-").pop());
      const nb = Number(b.split("-").pop());
      return na - nb;
    });
  if (numbered.length) return numbered[0];
  if (roles.includes("tbiam-manager")) return "tbiam-manager";
  return "";
}

/** Primary user realm role (`tbiam-user-1`, …) in canonical hyphen form. */
export function getPrimaryTbiamUserRole(user) {
  const roles = collectTbiamRoles(user).map(normalizeTbiamRoleKey);
  const numbered = roles
    .filter((r) => /^tbiam-user-\d+$/.test(r))
    .sort((a, b) => {
      const na = Number(a.split("-").pop());
      const nb = Number(b.split("-").pop());
      return na - nb;
    });
  if (numbered.length) return numbered[0];
  if (roles.includes("tbiam-user")) return "tbiam-user";
  return "";
}

/**
 * Keycloak realm role name the self-service API still validates (underscore).
 * `tbiam-manager-1` → `tbiam_manager_1`, `tbiam-user-1` → `tbiam_user_1`.
 */
export function toLegacyApiRealmRoleName(canonicalRole) {
  const key = normalizeTbiamRoleKey(canonicalRole);
  const manager = key.match(/^tbiam-manager-(\d+)$/);
  if (manager) return `tbiam_manager_${manager[1]}`;
  const endUser = key.match(/^tbiam-user-(\d+)$/);
  if (endUser) return `tbiam_user_${endUser[1]}`;
  return null;
}

/** True when Keycloak already has the legacy API alias for a hyphen role. */
export function hasLegacyApiRealmRole(roleNames, canonicalRole) {
  const legacy = toLegacyApiRealmRoleName(canonicalRole);
  if (!legacy) return true;
  const legacyKey = legacy.toLowerCase();
  return (roleNames || []).some(
    (r) => String(r).trim().toLowerCase().replace(/-/g, "_") === legacyKey
  );
}

/** Normalize TB IAM role lists on user_info (hyphen form only). */
export function enrichUserWithTbiamRoles(user) {
  if (!user || typeof user !== "object") return user;
  const canonical = [
    ...new Set(collectTbiamRoles(user).map(normalizeTbiamRoleKey).filter(Boolean)),
  ];
  return {
    ...user,
    keycloak_realm_roles: [
      ...new Set(
        [...(user.keycloak_realm_roles || []), ...canonical].map(
          normalizeTbiamRoleKey
        )
      ),
    ].filter(Boolean),
    roles: [
      ...new Set([...(user.roles || []), ...canonical].map(normalizeTbiamRoleKey)),
    ].filter(Boolean),
  };
}

export function hasTbiamManagerRole(user) {
  return collectTbiamRoles(user).some(isTbiamManagerRoleName);
}

export function hasTbiamUserRole(user) {
  return collectTbiamRoles(user).some(isTbiamUserRoleName);
}

/**
 * Roles that count as “known” for TB IAM microfrontends (must match IAM menu / product).
 * Users with none of these are sent to `/cybersio` (strict mode).
 */
const TBIAM_DEFINED_APP_ROLES = new Set([
  "admin",
  "user",
  "tbiam-admin",
  "tbiam-read-only-user",
  "tbiam-user",
  "tbiam-manager",
]);

function isKnownTbiamAppRole(role) {
  const key = normalizeTbiamRoleKey(role);
  if (!key) return false;
  if (TBIAM_DEFINED_APP_ROLES.has(key)) return true;
  return isTbiamManagerRoleName(role) || isTbiamUserRoleName(role);
}

/** True if the user has at least one TB IAM app role (explicit realm/client roles only). */
export function hasAnyDefinedTbiamAppRole(user) {
  const roles = collectTbiamRoles(user);
  return roles.some(isKnownTbiamAppRole);
}

/**
 * Full `/iam` admin console (strict): only `tbiam-admin`.
 * `tbiam-read-only-user` and other roles use `/iamuser` or `/cybersio` only.
 */
export function canAccessTbiamAdmin(user) {
  if (!user || typeof user !== "object") return false;
  return collectTbiamRoles(user).some(
    (r) => normalizeTbiamRoleKey(r) === "tbiam-admin"
  );
}

/** End-user account console only (`tbiam-user`), no `/iam` admin access. */
export function isTbiamEndUserOnly(user) {
  if (!user || typeof user !== "object") return false;
  return hasTbiamUserRole(user) && !canAccessTbiamAdmin(user);
}

/** `/iamuser` → Request Access (employees; admins can use all self-service screens). */
export function canAccessIamUserRequestAccess(user) {
  if (!user || typeof user !== "object") return false;
  if (canAccessTbiamAdmin(user)) return true;
  return hasTbiamUserRole(user) && !hasTbiamManagerRole(user);
}

/** `/iamuser` → Grant Access + audit logs (managers; admins included). */
export function canAccessIamUserGrantAccess(user) {
  if (!user || typeof user !== "object") return false;
  if (canAccessTbiamAdmin(user)) return true;
  return hasTbiamManagerRole(user);
}

/** Realm role names assigned in Keycloak (for diagnostics). */
export function listTbiamRealmRoleNames(user) {
  return collectTbiamRoles(user)
    .map(normalizeTbiamRoleKey)
    .filter((r) => r.startsWith("tbiam-"));
}

/** After TB IAM login (SSO, ROPC, or password), send the user to the right shell route. */
export function redirectByTbiamRoles(user) {
  const roles = collectTbiamRoles(user);

  const has = (r) => roles.includes(r);

  if (canAccessTbiamAdmin(user)) {
    window.location.href = "/iam/dashboard";
    return;
  }

  if (hasAnyDefinedTbiamAppRole(user)) {
    window.location.href = "/iamuser";
    return;
  }

  if (has("tbva-admin") || has("tbva-read-only-user") || has("tbva-user")) {
    window.location.href = "/va";
    return;
  }

  if (has("tbpamadmin")) {
    window.location.href = "/pam";
    return;
  }
  if (has("tbpamauditer")) {
    window.location.href = "/pam/session-list";
    return;
  }
  if (has("tbpamuser")) {
    window.location.href = "/pam/workbench";
    return;
  }

  window.location.href = "/cybersio";
}

/**
 * Persist tokens and user from /api/auth/sso/tbiam/complete (or similar) response body.
 */
export function persistTbiamLoginResponse(payload) {
  // Payload shape can be:
  // 1) direct backend result: { token, refreshToken, user, data, rbacCatalogExternalUserProfile, ... }
  // 2) axios response body (same as #1)
  // 3) axios response wrapper: { data: <backend result> }
  // We must prefer the object that actually has `token` + `user` at its top level.
  const d =
    payload?.token && payload?.user
      ? payload
      : payload?.data?.token && payload?.data?.user
        ? payload.data
        : payload?.data != null
          ? payload.data
          : payload;
  if (!d?.token || !d?.user) {
    throw new Error("Invalid TB IAM login response");
  }

  localStorage.setItem("access_token", d.token);
  localStorage.setItem("refresh_token", d.refreshToken || "");
  localStorage.setItem("pam_token", resolvePamTokenFromLogin(d));
  localStorage.setItem("keycloakAccessToken", d.keycloakAccessToken || "");
  localStorage.setItem("keycloakRefreshToken", d.keycloakRefreshToken || "");

  const idTok = d.idToken || d.id_token || d.keycloakIdToken;
  if (idTok) {
    localStorage.setItem("keycloak_id_token", idTok);
  } else {
    localStorage.removeItem("keycloak_id_token");
  }

  const enrichedUser = enrichUserWithTbiamRoles(d.user);
  localStorage.setItem("user_info", JSON.stringify(enrichedUser));
  if (d.rbacCatalogExternalUserProfile != null) {
    localStorage.setItem(
      "user_profile",
      JSON.stringify(d.rbacCatalogExternalUserProfile)
    );
  }
  if (d.user_profiles != null) {
    localStorage.setItem("mappedProfile", JSON.stringify(d.user_profiles));
  }
  if (d.user?.keycloak_realm) {
    localStorage.setItem("tbiam_realm", String(d.user.keycloak_realm));
  }

  const roles = collectTbiamRoles(d.user);
  const legacyAdmin = Array.isArray(d.user.roles) && d.user.roles.includes("admin");
  const isAdmin =
    legacyAdmin ||
    roles.includes("admin") ||
    roles.some((r) => /admin/i.test(r));
  localStorage.setItem("isAdmin", String(!!isAdmin));
}

async function requireSsoBase() {
  const configuration = await fetchConfiguration();
  const base = resolveSsoBackendUrl(configuration);
  if (!base) {
    throw new Error("SSO_BACKEND_URL or BACKEND_URL is not configured");
  }
  return base;
}

function normalizeRealmList(body) {
  if (!body || typeof body !== "object") return [];
  if (Array.isArray(body)) {
    if (body.length && typeof body[0] === "object") {
      return body
        .map((x) => x?.realm || x?.name || x?.id)
        .filter(Boolean)
        .map(String);
    }
    return body.map(String);
  }
  const nested =
    body?.data?.realms ??
    (Array.isArray(body?.data) ? body.data : null) ??
    body?.realms ??
    body?.data;
  if (Array.isArray(nested)) {
    if (nested.length && typeof nested[0] === "object") {
      return nested
        .map((x) => x?.realm || x?.name || x?.id)
        .filter(Boolean)
        .map(String);
    }
    return nested.map(String);
  }
  return [];
}

export async function getTbiamRealms() {
  const base = await requireSsoBase();
  const res = await axios.get(`${base}/api/auth/sso/tbiam/realms`);
  return normalizeRealmList(res.data);
}

/**
 * @param {string} realm
 * @param {string} [redirectUri] optional OAuth redirect_uri (must match IdP registration)
 * @returns {Promise<string>} authUrl (browser redirect target)
 */
export async function getTbiamAuthUrl(realm, redirectUri) {
  const { authUrl } = await getKeycloakSsoLoginRedirect({ realm, redirectUri });
  return authUrl;
}

export async function completeTbiamSso(pending) {
  const base = await requireSsoBase();
  try {
    return await axios.get(`${base}/api/auth/sso/tbiam/complete`, {
      params: { pending: String(pending) },
    });
  } catch (e) {
    if (e?.response?.status === 405) {
      return axios.post(`${base}/api/auth/sso/tbiam/complete`, {
        pending: String(pending),
      });
    }
    throw e;
  }
}

export async function getTbiamLogoutUrl(postLogoutRedirectUri, idTokenHint, realm) {
  const base = await requireSsoBase();
  const params = {
    post_logout_redirect_uri: postLogoutRedirectUri,
    id_token_hint: idTokenHint,
  };
  if (realm) params.realm = realm;
  const res = await axios.get(`${base}/api/auth/sso/tbiam/logout-url`, {
    params,
  });
  const data = res.data;
  return data?.logoutUrl || data?.url || data?.logout_url || null;
}
