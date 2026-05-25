// AsyncLocalStorage-based request context. Lets downstream code (service.js,
// helpers) read per-request state (tenant, super-admin flag, user id) without
// threading req through every call. Plan 2 populates the store from
// X-Tenant-* / X-Is-Super-Admin / X-User-Id headers via tenantContext middleware.

import { AsyncLocalStorage } from 'async_hooks';

const storage = new AsyncLocalStorage();

export const requestContext = {
    run(context, fn) {
        return storage.run(context, fn);
    },
    get() {
        return storage.getStore();
    },
    getTenantId() {
        const s = storage.getStore();
        return s ? s.tenantId : undefined;
    },
    getTenantCode() {
        const s = storage.getStore();
        return s ? s.tenantCode : undefined;
    },
    isSuperAdmin() {
        const s = storage.getStore();
        return !!(s && s.isSuperAdmin);
    },
    getUserId() {
        const s = storage.getStore();
        return s ? s.userId : undefined;
    },
    getPamToken() {
        const s = storage.getStore();
        return s ? s.pamToken : undefined;
    },
};

export default requestContext;
