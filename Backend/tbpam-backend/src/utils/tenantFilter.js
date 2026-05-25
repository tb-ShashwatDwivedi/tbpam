// Centralized tenant-scoping helpers for TBPAM queries.
//
// All helpers are context-sensitive (read from requestContext) and respect the
// MULTITENANCY_ENFORCE gate:
//   - enforce OFF (Plan 2 default): missing context is a no-op ({clause:'TRUE'})
//     so the service layer can adopt these helpers ahead of enforcement without
//     breaking existing routes.
//   - enforce ON (Plan 3+): missing context throws TENANT_CONTEXT_MISSING to
//     fail closed; super-admin returns the no-op shape so reads bypass but
//     writes must explicitly supply a tenant_id (callers check).

import { requestContext } from './requestContext.js';
import { query } from '../config/db.js';

const enforceOn = () => process.env.MULTITENANCY_ENFORCE === 'true';

/**
 * Returns the current tenant UUID or null.
 *   - super-admin → null (caller must handle: reads bypass, writes require explicit tenant_id)
 *   - no context + enforce ON → throws
 *   - no context + enforce OFF → null (dormant)
 */
export const currentTenantId = () => {
    const ctx = requestContext.get();
    if (!ctx) {
        if (enforceOn()) {
            const err = new Error('Tenant context missing');
            err.code = 'TENANT_CONTEXT_MISSING';
            throw err;
        }
        return null;
    }
    if (ctx.isSuperAdmin) return null;
    return ctx.tenantId || null;
};

/**
 * Builds a parameterized WHERE-clause fragment for tenant scoping.
 *
 * @param {number} paramIndex — the next free $N index for the outer query.
 * @param {string} [column='tenant_id'] — column to filter on.
 * @returns {{ clause: string, params: Array, nextIndex: number }}
 *   clause: 'TRUE' for super-admin/dormant no-op, otherwise `column = $N`.
 *   params: empty array in no-op case, [tenantId] otherwise.
 *   nextIndex: updated index the caller can continue numbering from.
 */
export const tenantScope = (paramIndex, column = 'tenant_id') => {
    const tid = currentTenantId();
    const ctx = requestContext.get();
    if (!tid || ctx?.isSuperAdmin) {
        return { clause: 'TRUE', params: [], nextIndex: paramIndex };
    }
    return {
        clause: `${column} = $${paramIndex}`,
        params: [tid],
        nextIndex: paramIndex + 1,
    };
};

/**
 * Builds an INNER JOIN fragment that constrains a Guacamole entity to the
 * current tenant via the supplied sidecar map.
 *
 *   guacJoin({ entityCol: 'entity_id', mapTable: 'tbpam_tenant_user_map', alias: 'm', paramIndex: 3 })
 *   → INNER JOIN tbpam_tenant_user_map m
 *        ON m.entity_id = ge.entity_id AND m.tenant_id = $3
 *
 * For super-admin / dormant mode the clause collapses to an unrestricted join
 * that does not narrow results (clause: '', params: []).
 */
export const guacJoin = ({ entityCol, mapTable, alias = 'ttm', outerRef, paramIndex }) => {
    if (!entityCol || !mapTable || !outerRef || typeof paramIndex !== 'number') {
        throw new Error('guacJoin requires entityCol, mapTable, outerRef and paramIndex');
    }
    const tid = currentTenantId();
    const ctx = requestContext.get();
    if (!tid || ctx?.isSuperAdmin) {
        return { join: '', params: [], nextIndex: paramIndex };
    }
    return {
        join: `INNER JOIN ${mapTable} ${alias} ON ${alias}.${entityCol} = ${outerRef} AND ${alias}.tenant_id = $${paramIndex}`,
        params: [tid],
        nextIndex: paramIndex + 1,
    };
};

/**
 * For writes: returns the tenant_id to embed in an INSERT.
 *   - regular user → tenant UUID (from context)
 *   - super-admin  → the explicit override if provided; otherwise throws
 *   - no context + enforce OFF → null (caller may skip tenant_id column)
 *   - no context + enforce ON  → throws
 */
export const tenantIdForWrite = (explicitOverride = undefined) => {
    const ctx = requestContext.get();
    if (ctx && ctx.isSuperAdmin) {
        if (!explicitOverride) {
            const err = new Error('Super-admin writes must supply an explicit tenant_id');
            err.code = 'TENANT_ID_REQUIRED_FOR_SUPER_ADMIN_WRITE';
            throw err;
        }
        return explicitOverride;
    }
    const tid = currentTenantId();
    if (tid) return tid;
    return explicitOverride || null;
};

/**
 * Resolve a tenant_id for a given TBPAM/Guacamole username.
 *
 *   1. If the current requestContext carries a tenantId (from gateway headers),
 *      use it immediately.
 *   2. Otherwise, look the username up in tbpam_tenant_user_map. This covers
 *      the case where tbpam is invoked with a local login (no gateway headers)
 *      but the user is already backfilled into a tenant.
 *   3. If nothing is found, return null. login_logs.tenant_id is nullable so
 *      this is a safe fallback during rollout.
 *
 * Never throws — failures fall back to null because login logging must not
 * block a user login.
 */
export const resolveTenantIdForUsername = async (username) => {
    if (!username) return null;
    try {
        const ctx = requestContext.get();
        if (ctx && ctx.tenantId && !ctx.isSuperAdmin) {
            return ctx.tenantId;
        }
        const res = await query(
            `SELECT ttum.tenant_id
             FROM tbpam_tenant_user_map ttum
             JOIN guacamole_entity ge ON ge.entity_id = ttum.entity_id
             WHERE ge.name = $1 AND ge.type = 'USER'
             LIMIT 1`,
            [username]
        );
        if (res.rowCount > 0 && res.rows[0].tenant_id) {
            return res.rows[0].tenant_id;
        }
    } catch (err) {
        // Swallow — login logging must not fail on a tenant lookup blip.
        console.warn(`[tenantFilter] resolveTenantIdForUsername("${username}") failed: ${err.message}`);
    }
    return null;
};

export default { currentTenantId, tenantScope, guacJoin, tenantIdForWrite, resolveTenantIdForUsername };
