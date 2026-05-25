// Best-effort sidecar mapping of a newly-created Guacamole entity to the
// current tenant.
//
// Runs only when the request context carries tenant info (i.e. the gateway
// sent X-Tenant-* headers and tenantContext middleware populated
// requestContext). A missing tenant context is a quiet no-op so nothing
// breaks while MULTITENANCY_ENFORCE is still off or for super-admin writes
// that have not specified a tenant.
//
// Failures are logged and swallowed — the Guac entity already exists
// successfully via REST, so an admin can retry the mapping later with a
// reconciliation job (Plan 4).

import { requestContext } from "../utils/requestContext.js";
import {
    attachExistingGuacResourceToTenant,
    GuacResourceNotFoundError,
} from "./guacTenantOps.js";

/**
 * @param {'user'|'user_group'|'connection'|'connection_group'} type
 * @param {string} name
 * @param {object} [opts]
 * @param {number|null} [opts.parentGroupId] — only meaningful for type='connection'
 * @returns {Promise<{ skipped?: boolean, mapped?: boolean, error?: string }>}
 */
export const bestEffortTenantPin = async (type, name, opts = {}) => {
    try {
        const ctx = requestContext.get() || {};
        const tenantId = ctx.tenantId || null;
        const tenantCode = ctx.tenantCode || null;
        if (!tenantId || !tenantCode || !name) {
            return { skipped: true };
        }
        await attachExistingGuacResourceToTenant({
            type,
            name,
            tenantId,
            tenantCode,
            parentGroupId: opts.parentGroupId ?? null,
        });
        return { mapped: true };
    } catch (err) {
        const code = err instanceof GuacResourceNotFoundError ? 'not_found' : 'error';
        console.warn(`[tenant-pin] sidecar mapping failed (${code}) for ${type}="${name}": ${err.message}`);
        return { error: err.message };
    }
};

export default bestEffortTenantPin;
