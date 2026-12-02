import { query } from '../config/db.js';

/**
 * Single source of truth for "may this user read this connection?".
 *
 * Guacamole 1.6 stores access as rows in guacamole_connection_permission with
 * one row per permission type (READ/UPDATE/DELETE/ADMINISTER). A user that
 * created a connection owns all four (the implicit creator permissions in
 * ModeledDirectoryObjectService), everybody else is shared a single READ row.
 *
 * Guacamole decides readability from the READ row only - see
 * ConnectionMapper.getReadableIDs (permission = 'READ'). Every tbPAM surface
 * that answers "can this user open this asset" must use the same rule, or the
 * UI contradicts itself (asset missing from the list while the access check
 * says the user already has access).
 */

/** All object permission types Guacamole can store for a connection or group. */
export const CONNECTION_PERMISSION_TYPES = ['READ', 'UPDATE', 'DELETE', 'ADMINISTER'];

/**
 * Entity ids that carry a user's access: the user itself plus every user group
 * the user is a member of. Mirrors Guacamole's isRelatedEntity fragment.
 *
 * Resolved from guacamole_entity only - not from guacamole_user - so users
 * that exist purely as an entity (LDAP-backed identities) still resolve.
 */
export const USER_ENTITY_IDS_SQL = (usernameRef) => `(
    SELECT ge.entity_id
    FROM guacamole_entity ge
    WHERE ge.type = 'USER'
      AND ge.name = ${usernameRef}
    UNION
    SELECT gug.entity_id
    FROM guacamole_entity ge
    JOIN guacamole_user_group_member ugm ON ugm.member_entity_id = ge.entity_id
    JOIN guacamole_user_group gug ON gug.user_group_id = ugm.user_group_id
    WHERE ge.type = 'USER'
      AND ge.name = ${usernameRef}
      AND gug.disabled = false
)`;

/**
 * SQL predicate matching connections the user may read: a READ grant on the
 * connection itself, or a READ grant on the connection group that holds it.
 */
export const READABLE_CONNECTION_SQL = (usernameRef) => `(
    EXISTS (
        SELECT 1
        FROM guacamole_connection_permission gcp
        WHERE gcp.connection_id = gc.connection_id
          AND gcp.permission = 'READ'
          AND gcp.entity_id IN ${USER_ENTITY_IDS_SQL(usernameRef)}
    )
    OR EXISTS (
        SELECT 1
        FROM guacamole_connection gc2
        JOIN guacamole_connection_group_permission ggp
          ON ggp.connection_group_id = gc2.parent_id
        WHERE gc2.connection_id = gc.connection_id
          AND ggp.permission = 'READ'
          AND ggp.entity_id IN ${USER_ENTITY_IDS_SQL(usernameRef)}
    )
)`;

/** Connections the user may read - direct READ grants plus group grants. */
export const listReadableConnectionIds = async (username) => {
    const name = String(username || '').trim();
    if (!name) return [];
    const result = await query(
        `SELECT DISTINCT gc.connection_id
         FROM guacamole_connection gc
         WHERE ${READABLE_CONNECTION_SQL('$1')}
         ORDER BY gc.connection_id ASC`,
        [name],
    );
    return (result.rows || []).map((row) => row.connection_id);
};

/** True when the user holds a READ grant on the connection (directly or via a group). */
export const userCanReadConnection = async (username, connectionId) => {
    const name = String(username || '').trim();
    const id = String(connectionId ?? '').trim();
    if (!name || !id) return false;
    const result = await query(
        `SELECT 1
         FROM guacamole_connection gc
         WHERE gc.connection_id = $2::int
           AND ${READABLE_CONNECTION_SQL('$1')}
         LIMIT 1`,
        [name, id],
    );
    return (result.rows || []).length > 0;
};

/**
 * Permission rows currently stored for one user/connection pair.
 * Used to verify that a grant actually landed on the user's entity.
 */
export const readConnectionPermissionTypes = async (username, connectionId) => {
    const name = String(username || '').trim();
    const id = String(connectionId ?? '').trim();
    if (!name || !id) return [];
    const result = await query(
        `SELECT DISTINCT gcp.permission
         FROM guacamole_connection_permission gcp
         WHERE gcp.connection_id = $2::int
           AND gcp.entity_id IN ${USER_ENTITY_IDS_SQL('$1')}
         ORDER BY gcp.permission ASC`,
        [name, id],
    );
    return (result.rows || []).map((row) => row.permission);
};

/**
 * Expand tbPAM's permission patch ops into the complete permission state.
 *
 * tbPAM sends one op per change: `add` grants access, `remove` revokes it.
 * Guacamole stores one row per permission type, and a user that created a
 * connection owns UPDATE/DELETE/ADMINISTER on it as well (the implicit
 * creator permissions in ModeledDirectoryObjectService). Revoking only the
 * READ row therefore leaves the asset in the user's permission list while
 * hiding it from their asset view - and leaves the user with delete rights on
 * an asset an administrator just revoked. A revoke must clear every
 * permission type for that user/asset pair.
 */
export const expandConnectionPermissionOps = (ops) => {
    if (!Array.isArray(ops)) return ops;
    const expanded = [];
    for (const op of ops) {
        const path = String(op?.path || '');
        const match = /^\/(connectionPermissions|connectionGroupPermissions)\/([^/]+)$/.exec(path);
        if (!match) {
            expanded.push(op);
            continue;
        }
        const prefix = match[1];
        const identifier = match[2];
        if (String(op?.op || '').toLowerCase() === 'remove') {
            for (const type of CONNECTION_PERMISSION_TYPES) {
                expanded.push({
                    op: 'remove',
                    path: `/${prefix}/${identifier}`,
                    value: type,
                });
            }
            continue;
        }
        const type = CONNECTION_PERMISSION_TYPES.includes(String(op?.value || '').toUpperCase())
            ? String(op.value).toUpperCase()
            : 'READ';
        expanded.push({
            op: 'add',
            path: `/${prefix}/${identifier}`,
            value: type,
        });
    }
    return expanded;
};

/**
 * Drop every permission row a user (or one of their groups) holds on a
 * connection. Safety net for a revoke that the Guacamole API did not fully
 * apply.
 */
export const removeConnectionPermissions = async (username, connectionId) => {
    const name = String(username || '').trim();
    const id = Number(connectionId);
    if (!name || !Number.isFinite(id)) return { ok: false, removed: 0 };
    const result = await query(
        `WITH removed AS (
            DELETE FROM guacamole_connection_permission gcp
            WHERE gcp.connection_id = $2::int
              AND gcp.entity_id IN ${USER_ENTITY_IDS_SQL('$1')}
            RETURNING 1
        )
        SELECT COUNT(*)::int AS removed FROM removed`,
        [name, id],
        { isWrite: true },
    );
    return { ok: true, removed: result?.rows?.[0]?.removed ?? 0 };
};

/**
 * Ensure the user really holds a READ grant on the connection.
 *
 * The Guacamole REST API is the primary writer; this is the safety net for
 * the case where the API answered 2xx but the row did not end up on the
 * user's entity (duplicate entities, group grants, stale owner rows).
 */
export const ensureConnectionReadGrant = async (username, connectionId) => {    const types = await readConnectionPermissionTypes(username, connectionId);
    if (types.includes('READ')) return { ok: true, repaired: false, types };
    const name = String(username || '').trim();
    const id = Number(connectionId);
    if (!name || !Number.isFinite(id)) {
        return { ok: false, repaired: false, types, reason: 'invalid-target' };
    }
    const entity = await query(
        `SELECT entity_id
         FROM guacamole_entity
         WHERE type = 'USER' AND name = $1
         ORDER BY entity_id ASC`,
        [name],
    );
    const entityIds = (entity?.rows || []).map((row) => row.entity_id);
    if (!entityIds.length) return { ok: false, repaired: false, types, reason: 'no-user-entity' };
    /* A user can exist as more than one entity (duplicate identities). The
       grant has to land on every one of them, otherwise the identity that
       holds the session still cannot see the asset. */
    for (const entityId of entityIds) {
        await query(
            `INSERT INTO guacamole_connection_permission (entity_id, permission, connection_id)
             VALUES ($1, 'READ'::guacamole_object_permission_type, $2::int)
             ON CONFLICT (entity_id, connection_id, permission) DO NOTHING`,
            [entityId, id],
            { isWrite: true },
        );
    }
    return { ok: true, repaired: true, types: [...types, 'READ'] };
};

/**
 * Ensure the user really holds a READ grant on a connection group. A group
 * grant makes every connection inside that group readable for the user.
 */
export const ensureConnectionGroupReadGrant = async (username, groupId) => {
    const name = String(username || '').trim();
    const id = Number(groupId);
    if (!name || !Number.isFinite(id)) {
        return { ok: false, repaired: false, reason: 'invalid-target' };
    }
    const existing = await query(
        `SELECT 1
         FROM guacamole_connection_group_permission ggp
         WHERE ggp.connection_group_id = $2::int
           AND ggp.permission = 'READ'
           AND ggp.entity_id IN ${USER_ENTITY_IDS_SQL('$1')}
         LIMIT 1`,
        [name, id],
    );
    if ((existing.rows || []).length) return { ok: true, repaired: false };
    const entity = await query(
        `SELECT entity_id
         FROM guacamole_entity
         WHERE type = 'USER' AND name = $1
         ORDER BY entity_id ASC`,
        [name],
    );
    const entityIds = (entity?.rows || []).map((row) => row.entity_id);
    if (!entityIds.length) return { ok: false, repaired: false, reason: 'no-user-entity' };
    for (const entityId of entityIds) {
        await query(
            `INSERT INTO guacamole_connection_group_permission (entity_id, permission, connection_group_id)
             VALUES ($1, 'READ'::guacamole_object_permission_type, $2::int)
             ON CONFLICT (entity_id, connection_group_id, permission) DO NOTHING`,
            [entityId, id],
            { isWrite: true },
        );
    }
    return { ok: true, repaired: true };
};

/** Drop every group permission row the user holds on a connection group. */
export const removeConnectionGroupPermissions = async (username, groupId) => {
    const name = String(username || '').trim();
    const id = Number(groupId);
    if (!name || !Number.isFinite(id)) return { ok: false, removed: 0 };
    const result = await query(
        `WITH removed AS (
            DELETE FROM guacamole_connection_group_permission ggp
            WHERE ggp.connection_group_id = $2::int
              AND ggp.entity_id IN ${USER_ENTITY_IDS_SQL('$1')}
            RETURNING 1
        )
        SELECT COUNT(*)::int AS removed FROM removed`,
        [name, id],
        { isWrite: true },
    );
    return { ok: true, removed: result?.rows?.[0]?.removed ?? 0 };
};

/**
 * Drop permission rows that no longer grant access.
 *
 * Guacamole only treats a connection as readable when a READ row exists. Rows
 * with UPDATE/DELETE/ADMINISTER but without READ are leftovers of a revoke
 * that only cleared the READ row - they keep the asset listed for the user
 * while hiding it from their asset view, and they leave the user with delete
 * rights on an asset an administrator revoked.
 */
export const pruneOrphanConnectionPermissions = async (username) => {
    const name = String(username || '').trim();
    if (!name) return { connections: 0, groups: 0 };
    const connections = await query(
        `WITH removed AS (
            DELETE FROM guacamole_connection_permission gcp
            WHERE gcp.entity_id IN ${USER_ENTITY_IDS_SQL('$1')}
              AND gcp.permission <> 'READ'
              AND NOT EXISTS (
                  SELECT 1
                  FROM guacamole_connection_permission readable
                  WHERE readable.entity_id = gcp.entity_id
                    AND readable.connection_id = gcp.connection_id
                    AND readable.permission = 'READ'
              )
            RETURNING 1
        )
        SELECT COUNT(*)::int AS removed FROM removed`,
        [name],
        { isWrite: true },
    );
    const groups = await query(
        `WITH removed AS (
            DELETE FROM guacamole_connection_group_permission ggp
            WHERE ggp.entity_id IN ${USER_ENTITY_IDS_SQL('$1')}
              AND ggp.permission <> 'READ'
              AND NOT EXISTS (
                  SELECT 1
                  FROM guacamole_connection_group_permission readable
                  WHERE readable.entity_id = ggp.entity_id
                    AND readable.connection_group_id = ggp.connection_group_id
                    AND readable.permission = 'READ'
              )
            RETURNING 1
        )
        SELECT COUNT(*)::int AS removed FROM removed`,
        [name],
        { isWrite: true },
    );
    return {
        connections: connections?.rows?.[0]?.removed ?? 0,
        groups: groups?.rows?.[0]?.removed ?? 0,
    };
};
