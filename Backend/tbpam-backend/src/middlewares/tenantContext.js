// Tenant-context middleware for TBPAM.
//
// Reads gateway-injected headers (X-Tenant-Id, X-Tenant-Code, X-Tenant-Domain,
// X-Is-Super-Admin, X-User-Id) and wraps the rest of the request in a
// requestContext.run(...) scope so downstream service.js/helpers can read
// tenant state without threading req through every call.
//
// Behavior is controlled by MULTITENANCY_ENFORCE:
//  - 'true'  → fail closed: requests without either tenant context or
//              super-admin are rejected with 400 TENANT_HEADER_REQUIRED.
//  - anything else (default, Plan 2 dormant mode) → best-effort; no rejection,
//              context is simply empty when headers are absent.
//
// The middleware is explicitly NOT mounted on /health, /internal/*, or
// /v1/tbpam/getAuthToken (login) routes — those are pre-tenant by design.

import { requestContext } from '../utils/requestContext.js';

const ENFORCE = () => process.env.MULTITENANCY_ENFORCE === 'true';

const pickHeader = (req, name) => {
    const v = req.headers?.[name.toLowerCase()];
    if (Array.isArray(v)) return v[0];
    return typeof v === 'string' && v.length ? v : undefined;
};

export const tenantContext = (req, res, next) => {
    const tenantId = pickHeader(req, 'x-tenant-id');
    const tenantCode = pickHeader(req, 'x-tenant-code');
    const tenantDomain = pickHeader(req, 'x-tenant-domain');
    const isSuperAdmin = pickHeader(req, 'x-is-super-admin') === 'true';
    const userId = pickHeader(req, 'x-user-id');

    const ctx = {
        tenantId: tenantId || null,
        tenantCode: tenantCode || null,
        tenantDomain: tenantDomain || null,
        isSuperAdmin,
        userId: userId || null,
        pamToken: req.pam_auth_token || null,
    };

    if (ENFORCE()) {
        if (!ctx.tenantId && !ctx.isSuperAdmin) {
            return res.status(400).json({
                message: 'Tenant header required',
                code: 'TENANT_HEADER_REQUIRED',
            });
        }
    }

    // Expose on req too for controllers that want direct access without
    // pulling in requestContext.
    req.tenantContext = ctx;

    return requestContext.run(ctx, () => next());
};

export default tenantContext;
