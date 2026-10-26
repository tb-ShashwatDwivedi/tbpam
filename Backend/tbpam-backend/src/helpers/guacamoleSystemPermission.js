import { query } from '../config/db.js';

const CACHE_TTL_MS = 5 * 60 * 1000;
const permissionCache = new Map();

const ENTITY_IDS_SQL = `
    WITH user_entity AS (
        SELECT gu.entity_id
        FROM guacamole_user gu
        JOIN guacamole_entity ge ON ge.entity_id = gu.entity_id
        WHERE ge.name = $1
          AND ge.type = 'USER'
    )
    SELECT DISTINCT entity_id
    FROM (
        SELECT entity_id FROM user_entity
        UNION
        SELECT gug.entity_id
        FROM user_entity ue
        JOIN guacamole_user_group_member ugm ON ugm.member_entity_id = ue.entity_id
        JOIN guacamole_user_group gug ON gug.user_group_id = ugm.user_group_id
    ) entities`;

const SYSTEM_PERMISSIONS_SQL = `
    SELECT DISTINCT permission
    FROM guacamole_system_permission
    WHERE entity_id = ANY($1::int[])
      AND permission IN ('ADMINISTER', 'AUDIT')`;

/**
 * Resolve Guacamole entity ids for a username (user + parent user groups).
 */
export const getEntityIdsForUsername = async (username) => {
    const result = await query(ENTITY_IDS_SQL, [username]);
    return result.rows.map((row) => row.entity_id);
};

/**
 * Load ADMINISTER / AUDIT flags for a username (cached).
 * - ADMINISTER → full bypass (allowed for any asset)
 * - AUDIT or not in guacamole_system_permission → normal user (asset_request + connection checks)
 */
export const getSystemAccessFlags = async (username) => {
    const key = String(username).trim().toLowerCase();
    const cached = permissionCache.get(key);
    if (cached && Date.now() < cached.expiresAt) {
        return cached.flags;
    }

    const entityIds = await getEntityIdsForUsername(username);
    if (!entityIds.length) {
        const flags = { isAdmin: false, isAudit: false, bypass: false, entityIds: [] };
        permissionCache.set(key, { flags, expiresAt: Date.now() + CACHE_TTL_MS });
        return flags;
    }

    const permRes = await query(SYSTEM_PERMISSIONS_SQL, [entityIds]);
    const permissions = new Set(permRes.rows.map((row) => row.permission));
    const isAdmin = permissions.has('ADMINISTER');
    const isAudit = permissions.has('AUDIT');

    const flags = {
        isAdmin,
        isAudit,
        bypass: isAdmin,
        entityIds,
    };

    permissionCache.set(key, { flags, expiresAt: Date.now() + CACHE_TTL_MS });
    return flags;
};

const PAM_AUDITOR_PROFILE_ROLES = ['auditor', 'audit', 'tbpamauditer', 'systemauditor'];

/** PAM auditor (not administer): must list all live sessions like ADMINISTER. */
export const shouldListAllActiveConnections = async (username) => {
    const name = String(username || '').trim();
    if (!name) return false;

    const flags = await getSystemAccessFlags(name);
    if (flags.isAdmin) return false;
    if (flags.isAudit) return true;

    const res = await query(
        `SELECT 1
         FROM guacamole_user gu
         JOIN guacamole_entity ge ON ge.entity_id = gu.entity_id AND ge.type = 'USER'
         LEFT JOIN user_profiles up ON up.guac_user_id = gu.user_id
         WHERE LOWER(ge.name) = LOWER($1)
           AND LOWER(COALESCE(up.role, '')) = ANY($2::text[])
         LIMIT 1`,
        [name, PAM_AUDITOR_PROFILE_ROLES],
    );
    return res.rows.length > 0;
};

/** Clear cached permissions (e.g. after role change). */
export const clearSystemPermissionCache = (username) => {
    if (username) {
        permissionCache.delete(String(username).trim().toLowerCase());
    } else {
        permissionCache.clear();
    }
};
