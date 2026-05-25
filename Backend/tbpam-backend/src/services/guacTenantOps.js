// Non-invasive Guacamole tenant operations.
//
// We don't modify guacamole_* DDL. Tenant scoping is achieved via:
//   1. A per-tenant root user-group:  tenant::<code>::root
//   2. Sidecar mapping tables (tbpam_tenant_*_map) that pin every Guac entity
//      to exactly one tenant_id.
//   3. Guacamole-native permissions granted to the tenant root group so that
//      in-product permission checks already isolate tenants.
//
// Public surface:
//   ensureTenantRootGroup(tenantId, tenantCode, { client? })
//   createTenantScopedGuacResource({ type, tenantId, createGuac, getId })

import { query, withTransaction } from '../config/db.js';

const TENANT_ROOT_NAME = (code) => `tenant::${code}::root`;

const SUPPORTED_RESOURCE_TYPES = new Set([
    'connection',
    'connection_group',
    'user',
    'user_group',
]);

const MAP_TABLE = {
    connection: 'tbpam_tenant_connection_map',
    connection_group: 'tbpam_tenant_connection_group_map',
    user: 'tbpam_tenant_user_map',
    user_group: 'tbpam_tenant_user_group_map',
};

const MAP_COLUMN = {
    connection: 'connection_id',
    connection_group: 'connection_group_id',
    user: 'entity_id',
    user_group: 'user_group_id',
};

const runQuery = async (client, text, params) => {
    if (client) return client.query(text, params);
    return query(text, params, { isWrite: true });
};

/**
 * Ensures that a `tenant::<code>::root` user group exists in Guacamole and is
 * mapped as the tenant's root in `tbpam_tenant_user_group_map`. Idempotent.
 *
 * @param {string} tenantId    — UUID
 * @param {string} tenantCode  — gateway tenant.code (lowercase, slug)
 * @param {object} [opts]
 * @param {object} [opts.client] — optional PG client (use inside withTransaction).
 * @returns {{ userGroupId: number, entityId: number, name: string, created: boolean }}
 */
export const ensureTenantRootGroup = async (tenantId, tenantCode, opts = {}) => {
    if (!tenantId) throw new Error('ensureTenantRootGroup: tenantId is required');
    if (!tenantCode) throw new Error('ensureTenantRootGroup: tenantCode is required');

    const client = opts.client || null;
    const name = TENANT_ROOT_NAME(tenantCode);

    // 1. Look for an existing map row for this tenant (is_tenant_root).
    const existing = await runQuery(
        client,
        `SELECT m.user_group_id, ug.entity_id, e.name
         FROM tbpam_tenant_user_group_map m
         JOIN guacamole_user_group ug ON ug.user_group_id = m.user_group_id
         JOIN guacamole_entity e ON e.entity_id = ug.entity_id
         WHERE m.tenant_id = $1 AND m.is_tenant_root = TRUE
         LIMIT 1`,
        [tenantId]
    );
    if (existing.rowCount > 0) {
        return {
            userGroupId: existing.rows[0].user_group_id,
            entityId: existing.rows[0].entity_id,
            name: existing.rows[0].name,
            created: false,
        };
    }

    // 2. Look for an entity/user_group with the canonical name (idempotency
    //    when the map row is missing but the group already exists).
    const byName = await runQuery(
        client,
        `SELECT ug.user_group_id, ug.entity_id
         FROM guacamole_user_group ug
         JOIN guacamole_entity e ON e.entity_id = ug.entity_id
         WHERE e.name = $1 AND e.type = 'USER_GROUP'
         LIMIT 1`,
        [name]
    );

    let userGroupId;
    let entityId;
    if (byName.rowCount > 0) {
        userGroupId = byName.rows[0].user_group_id;
        entityId = byName.rows[0].entity_id;
    } else {
        // 3. Create entity + user_group.
        const ent = await runQuery(
            client,
            `INSERT INTO guacamole_entity (name, type) VALUES ($1, 'USER_GROUP') RETURNING entity_id`,
            [name]
        );
        entityId = ent.rows[0].entity_id;
        const ug = await runQuery(
            client,
            `INSERT INTO guacamole_user_group (entity_id) VALUES ($1) RETURNING user_group_id`,
            [entityId]
        );
        userGroupId = ug.rows[0].user_group_id;
    }

    // 4. Insert the map row (ON CONFLICT DO NOTHING to stay idempotent).
    await runQuery(
        client,
        `INSERT INTO tbpam_tenant_user_group_map (tenant_id, user_group_id, is_tenant_root)
         VALUES ($1, $2, TRUE)
         ON CONFLICT (user_group_id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, is_tenant_root = TRUE`,
        [tenantId, userGroupId]
    );

    return { userGroupId, entityId, name, created: true };
};

/**
 * Transactional helper for creating a new Guacamole entity that must be pinned
 * to a tenant.
 *
 *   - Runs everything inside a single BEGIN/COMMIT so a failure mid-way rolls
 *     the Guacamole insert back (no orphaned rows).
 *   - createGuac(client) must INSERT the Guac row and return its numeric id.
 *   - After the Guac insert we write the matching sidecar-map row, and (when
 *     applicable) grant read/update/delete on the new resource to the tenant
 *     root group so existing Guacamole permission checks treat it as tenant
 *     property.
 *
 * @param {object} params
 * @param {string} params.type       — one of 'connection'|'connection_group'|'user'|'user_group'
 * @param {string} params.tenantId
 * @param {string} params.tenantCode
 * @param {Function} params.createGuac — async (client) => numeric id
 * @param {object}  [params.extraMap]  — extra columns for the map INSERT
 * @returns {{ id: number, tenantId: string }}
 */
export const createTenantScopedGuacResource = async ({
    type,
    tenantId,
    tenantCode,
    createGuac,
    extraMap,
}) => {
    if (!SUPPORTED_RESOURCE_TYPES.has(type)) {
        throw new Error(`createTenantScopedGuacResource: unsupported type '${type}'`);
    }
    if (!tenantId) throw new Error('createTenantScopedGuacResource: tenantId is required');
    if (!tenantCode) throw new Error('createTenantScopedGuacResource: tenantCode is required');
    if (typeof createGuac !== 'function') {
        throw new Error('createTenantScopedGuacResource: createGuac must be a function');
    }

    return withTransaction(async (client) => {
        const rootGroup = await ensureTenantRootGroup(tenantId, tenantCode, { client });

        const newId = await createGuac(client);
        if (typeof newId !== 'number' || !Number.isFinite(newId)) {
            throw new Error('createGuac must return a numeric id');
        }

        // For type='user', the sidecar map keys on guacamole_entity.entity_id,
        // not the numeric user_id returned by createGuac. Resolve the entity_id
        // now so the FK to guacamole_entity is satisfied.
        let mapId = newId;
        let userEntityId = null;
        if (type === 'user') {
            const e = await client.query(
                `SELECT entity_id FROM guacamole_user WHERE user_id = $1 LIMIT 1`,
                [newId]
            );
            if (e.rowCount === 0) {
                throw new Error(`createGuac returned user_id=${newId} but no guacamole_user row was found`);
            }
            userEntityId = e.rows[0].entity_id;
            mapId = userEntityId;
        }

        const mapTable = MAP_TABLE[type];
        const mapCol = MAP_COLUMN[type];
        const extraCols = extraMap ? Object.keys(extraMap) : [];
        const extraVals = extraMap ? Object.values(extraMap) : [];
        const cols = ['tenant_id', mapCol, ...extraCols];
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        await client.query(
            `INSERT INTO ${mapTable} (${cols.join(', ')}) VALUES (${placeholders})`,
            [tenantId, mapId, ...extraVals]
        );

        // Grant tenant-root-group permissions on the resource where Guacamole
        // supports it (connection, connection_group, user, user_group).
        if (type === 'connection') {
            await client.query(
                `INSERT INTO guacamole_connection_permission (entity_id, connection_id, permission)
                 VALUES ($1,$2,'READ'),($1,$2,'UPDATE'),($1,$2,'DELETE'),($1,$2,'ADMINISTER')
                 ON CONFLICT DO NOTHING`,
                [rootGroup.entityId, newId]
            );
        } else if (type === 'connection_group') {
            await client.query(
                `INSERT INTO guacamole_connection_group_permission (entity_id, connection_group_id, permission)
                 VALUES ($1,$2,'READ'),($1,$2,'UPDATE'),($1,$2,'DELETE'),($1,$2,'ADMINISTER')
                 ON CONFLICT DO NOTHING`,
                [rootGroup.entityId, newId]
            );
        } else if (type === 'user') {
            await client.query(
                `INSERT INTO guacamole_user_permission (entity_id, affected_user_id, permission)
                 VALUES ($1,$2,'READ'),($1,$2,'UPDATE'),($1,$2,'DELETE'),($1,$2,'ADMINISTER')
                 ON CONFLICT DO NOTHING`,
                [rootGroup.entityId, newId]
            );
            // Also add user to the tenant-root group so it inherits tenant perms.
            await client.query(
                `INSERT INTO guacamole_user_group_member (user_group_id, member_entity_id)
                 SELECT $1, ge.entity_id FROM guacamole_user gu
                 JOIN guacamole_entity ge ON ge.entity_id = gu.entity_id
                 WHERE gu.user_id = $2
                 ON CONFLICT DO NOTHING`,
                [rootGroup.userGroupId, newId]
            );
        } else if (type === 'user_group') {
            await client.query(
                `INSERT INTO guacamole_user_group_permission (entity_id, affected_user_group_id, permission)
                 VALUES ($1,$2,'READ'),($1,$2,'UPDATE'),($1,$2,'DELETE'),($1,$2,'ADMINISTER')
                 ON CONFLICT DO NOTHING`,
                [rootGroup.entityId, newId]
            );
        }

        return { id: newId, tenantId, tenantRootGroupId: rootGroup.userGroupId };
    });
};

/**
 * Thrown when attachExistingGuacResourceToTenant is asked to map a Guac
 * entity that doesn't exist (yet) in the Guacamole database.
 */
export class GuacResourceNotFoundError extends Error {
    constructor(type, name, extra) {
        super(`Guacamole ${type} "${name}" not found${extra ? ` (${extra})` : ''}`);
        this.name = 'GuacResourceNotFoundError';
        this.type = type;
        this.resourceName = name;
    }
}

const lookupGuacResourceId = async (client, type, name, parentGroupId) => {
    if (type === 'user') {
        const r = await client.query(
            `SELECT gu.user_id AS id, gu.entity_id AS entity_id
             FROM guacamole_user gu
             JOIN guacamole_entity ge ON ge.entity_id = gu.entity_id
             WHERE ge.name = $1 AND ge.type = 'USER'
             LIMIT 1`,
            [name]
        );
        return r.rowCount ? r.rows[0] : null;
    }
    if (type === 'user_group') {
        const r = await client.query(
            `SELECT gug.user_group_id AS id, gug.entity_id AS entity_id
             FROM guacamole_user_group gug
             JOIN guacamole_entity ge ON ge.entity_id = gug.entity_id
             WHERE ge.name = $1 AND ge.type = 'USER_GROUP'
             LIMIT 1`,
            [name]
        );
        return r.rowCount ? r.rows[0] : null;
    }
    if (type === 'connection') {
        const sql = parentGroupId == null
            ? `SELECT connection_id AS id FROM guacamole_connection
               WHERE connection_name = $1 AND parent_id IS NULL LIMIT 1`
            : `SELECT connection_id AS id FROM guacamole_connection
               WHERE connection_name = $1 AND parent_id = $2 LIMIT 1`;
        const params = parentGroupId == null ? [name] : [name, parentGroupId];
        const r = await client.query(sql, params);
        return r.rowCount ? r.rows[0] : null;
    }
    if (type === 'connection_group') {
        const r = await client.query(
            `SELECT connection_group_id AS id FROM guacamole_connection_group
             WHERE connection_group_name = $1 LIMIT 1`,
            [name]
        );
        return r.rowCount ? r.rows[0] : null;
    }
    throw new Error(`lookupGuacResourceId: unsupported type '${type}'`);
};

/**
 * Attach an already-created Guacamole entity (via REST) to a tenant, in one
 * transaction:
 *   1. Look up the entity's numeric id by name + type.
 *   2. Upsert the matching sidecar map row.
 *   3. Grant the tenant-root group READ/UPDATE/DELETE/ADMINISTER permissions
 *      on the resource (idempotent via ON CONFLICT DO NOTHING).
 *   4. For users: add the user to the tenant-root user_group so they inherit
 *      tenant-wide permissions.
 *
 * Idempotent — calling twice is safe and returns `alreadyMapped: true` on
 * subsequent calls.
 *
 * @param {object} params
 * @param {'connection'|'connection_group'|'user'|'user_group'} params.type
 * @param {string} params.name — guacamole_entity.name for user/user_group,
 *   connection_name for connection, connection_group_name for connection_group
 * @param {string} params.tenantId
 * @param {string} params.tenantCode
 * @param {number|null} [params.parentGroupId] — only for type='connection',
 *   to disambiguate same-named connections under different groups.
 * @returns {Promise<{ id: number, tenantId: string, tenantRootGroupId: number, alreadyMapped: boolean }>}
 */
export const attachExistingGuacResourceToTenant = async ({
    type,
    name,
    tenantId,
    tenantCode,
    parentGroupId = null,
}) => {
    if (!SUPPORTED_RESOURCE_TYPES.has(type)) {
        throw new Error(`attachExistingGuacResourceToTenant: unsupported type '${type}'`);
    }
    if (!name) throw new Error('attachExistingGuacResourceToTenant: name is required');
    if (!tenantId) throw new Error('attachExistingGuacResourceToTenant: tenantId is required');
    if (!tenantCode) throw new Error('attachExistingGuacResourceToTenant: tenantCode is required');

    return withTransaction(async (client) => {
        const rootGroup = await ensureTenantRootGroup(tenantId, tenantCode, { client });

        const found = await lookupGuacResourceId(client, type, name, parentGroupId);
        if (!found) {
            throw new GuacResourceNotFoundError(type, name, parentGroupId != null ? `parent_id=${parentGroupId}` : null);
        }
        const newId = found.id;

        // For type='user' the sidecar map keys on guacamole_entity.entity_id;
        // use that as the map key even though `newId` (for perms) is user_id.
        const mapTable = MAP_TABLE[type];
        const mapCol = MAP_COLUMN[type];
        const mapId = type === 'user' ? found.entity_id : newId;

        const existing = await client.query(
            `SELECT 1 FROM ${mapTable} WHERE ${mapCol} = $1 LIMIT 1`,
            [mapId]
        );
        const alreadyMapped = existing.rowCount > 0;

        if (!alreadyMapped) {
            await client.query(
                `INSERT INTO ${mapTable} (tenant_id, ${mapCol}) VALUES ($1, $2)
                 ON CONFLICT DO NOTHING`,
                [tenantId, mapId]
            );
        }

        if (type === 'connection') {
            await client.query(
                `INSERT INTO guacamole_connection_permission (entity_id, connection_id, permission)
                 VALUES ($1,$2,'READ'),($1,$2,'UPDATE'),($1,$2,'DELETE'),($1,$2,'ADMINISTER')
                 ON CONFLICT DO NOTHING`,
                [rootGroup.entityId, newId]
            );
        } else if (type === 'connection_group') {
            await client.query(
                `INSERT INTO guacamole_connection_group_permission (entity_id, connection_group_id, permission)
                 VALUES ($1,$2,'READ'),($1,$2,'UPDATE'),($1,$2,'DELETE'),($1,$2,'ADMINISTER')
                 ON CONFLICT DO NOTHING`,
                [rootGroup.entityId, newId]
            );
        } else if (type === 'user') {
            await client.query(
                `INSERT INTO guacamole_user_permission (entity_id, affected_user_id, permission)
                 VALUES ($1,$2,'READ'),($1,$2,'UPDATE'),($1,$2,'DELETE'),($1,$2,'ADMINISTER')
                 ON CONFLICT DO NOTHING`,
                [rootGroup.entityId, newId]
            );
            // Add user (by its entity_id) to the tenant-root user_group.
            await client.query(
                `INSERT INTO guacamole_user_group_member (user_group_id, member_entity_id)
                 VALUES ($1, $2)
                 ON CONFLICT DO NOTHING`,
                [rootGroup.userGroupId, found.entity_id]
            );
        } else if (type === 'user_group') {
            await client.query(
                `INSERT INTO guacamole_user_group_permission (entity_id, affected_user_group_id, permission)
                 VALUES ($1,$2,'READ'),($1,$2,'UPDATE'),($1,$2,'DELETE'),($1,$2,'ADMINISTER')
                 ON CONFLICT DO NOTHING`,
                [rootGroup.entityId, newId]
            );
        }

        return {
            id: newId,
            tenantId,
            tenantRootGroupId: rootGroup.userGroupId,
            alreadyMapped,
        };
    });
};

export default {
    ensureTenantRootGroup,
    createTenantScopedGuacResource,
    attachExistingGuacResourceToTenant,
    GuacResourceNotFoundError,
};
