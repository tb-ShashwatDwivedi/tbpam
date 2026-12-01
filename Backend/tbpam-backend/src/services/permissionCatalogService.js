/**
 * tbPAM permission catalog.
 *
 * The catalog is owned by the CyberSIO identity service. On every backend
 * restart we pull the full catalog from `GET /v2/api/permissions/batch` and
 * persist it to `data/permissions.json`, so the backend keeps a local copy
 * that survives a restart and stays available when CyberSIO is unreachable.
 *
 * The catalog is read-only here: permissions are created and edited in the
 * identity service, never from tbPAM.
 */

import fs from 'fs';
import path from 'path';
import { cybersioV2Request, isCybersioPeerConfigured } from './cybersioInternalClient.js';

export const PERMISSIONS_BATCH_PATH = '/v2/api/permissions/batch';

/** The product whose permissions this backend seeds into CyberSIO. */
const OWNED_PRODUCT_CODE = 'tbpam';

/** CyberSIO accepts at most 100 permissions per batch create call. */
const SEED_CHUNK_SIZE = 100;

/**
 * Where the seeded catalog lives. Hardcoded so every backend process reads and
 * writes the same file: <backend root>/data/permissions.json
 * (WORKDIR is the backend root in Docker).
 */
export const CATALOG_FILE_PATH = path.join(process.cwd(), 'data', 'permissions.json');

const SEARCHABLE_FIELDS = [
    'permission_key',
    'description',
    'product_code',
    'product_name',
    'resource_code',
    'resource_name',
    'action_code',
];

const catalogState = {
    permissions: [],
    seededAt: null,
    source: null,
    lastStatus: null,
    lastError: null,
    lastDurationMs: null,
};

const catalogFilePath = () => CATALOG_FILE_PATH;

const extractErrorMessage = (body) =>
    body?.error?.message ||
    body?.message ||
    body?.data?.message ||
    'Unknown error';

const asArray = (value) => (Array.isArray(value) ? value : []);

/**
 * The batch endpoint returns `{ status, totalCount, data: [...] }`. Be tolerant
 * about the envelope so a shape change upstream degrades to an empty catalog
 * instead of throwing inside the startup path.
 */
export const extractPermissionRows = (payload) => {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return [];

    const candidates = [payload.data, payload.permissions, payload.items, payload.results];
    for (const candidate of candidates) {
        if (Array.isArray(candidate)) return candidate;
    }

    const nested = payload.data;
    if (nested && typeof nested === 'object') {
        for (const candidate of [nested.items, nested.permissions, nested.results]) {
            if (Array.isArray(candidate)) return candidate;
        }
    }

    return [];
};

const CORE_RESOURCE = 'tbpamcore';

/** Catalog name for the core system permissions. The old resource name is not stored. */
const asCoreResource = (code) => (code === 'guacamole' ? CORE_RESOURCE : code);

/**
 * IAM screens that used to be gated by CyberSIO's own keys
 * (`cybersio.role.read`, `cybersio.permission.read`, `cybersio.profile.read`).
 * They use singular resource codes (`tbpam.role.*`) so CyberSIO IAM routes accept
 * the same keys on the proxied JWT (`*.role.read`, not `*.roles.read`).
 * (or implied by `tbpam.administer`) from Roles.
 */
const CORE_PAGE_PERMISSIONS = ['role', 'permission', 'profile'].flatMap((resource_code) =>
    ['read', 'create', 'update', 'delete'].map((action_code) => ({ resource_code, action_code })),
);

const requiredPermission = (resource_code, action_code, description) => ({
    product_code: 'tbpam',
    product_name: 'tbPAM',
    resource_code,
    resource: resource_code,
    resource_name: resource_code,
    action_code,
    description: description || `tbpam.${resource_code}.${action_code}`,
    is_enabled: true,
});

const catalogIdentity = (permission) =>
    [
        String(permission.product_code || '').toLowerCase(),
        permission.resource_code,
        permission.action_code,
    ].join('.');

/** Always include administer + the IAM page keys, even if CyberSIO GET omitted them. */
export const withRequiredCatalogPermissions = (permissions = []) => {
    const required = [
        requiredPermission('administer', 'administer', 'tbpam.administer'),
        ...CORE_PAGE_PERMISSIONS.map(({ resource_code, action_code }) =>
            requiredPermission(resource_code, action_code)
        ),
    ].map(normalizePermission);

    const owned = asArray(permissions)
        .map(normalizePermission)
        .filter(
            (permission) =>
                String(permission.product_code || '').toLowerCase() === OWNED_PRODUCT_CODE
        );

    const seen = new Set(owned.map(catalogIdentity));
    return [...required.filter((permission) => !seen.has(catalogIdentity(permission))), ...owned];
};

export const normalizePermission = (raw = {}) => {
    const product_code = raw.product_code ?? raw.productCode ?? '';
    const resource_code = asCoreResource(raw.resource_code ?? raw.resourceCode ?? raw.resource ?? '');
    const action_code = raw.action_code ?? raw.actionCode ?? '';
    const derived = product_code && resource_code && action_code
        ? `${product_code}.${resource_code}.${action_code}`
        : '';
    const incoming = raw.permission_key ?? raw.permissionKey ?? '';
    const permission_key = incoming.startsWith('tbpam.guacamole.')
        ? `tbpam.${CORE_RESOURCE}.${incoming.slice('tbpam.guacamole.'.length)}`
        : (String(resource_code).toLowerCase() === 'administer'
            ? `${String(product_code || 'tbpam').toLowerCase()}.administer`
            : (incoming || derived));
    let description = raw.description ?? '';
    if (/guacamole/i.test(description)) description = permission_key || derived;

    return {
        permission_key,
        description,
        is_enabled: raw.is_enabled ?? raw.isEnabled ?? raw.enabled ?? true,
        product_code,
        product_name: raw.product_name ?? raw.productName ?? '',
        resource_code,
        resource_name: asCoreResource(raw.resource_name ?? raw.resourceName ?? resource_code),
        action_code,
    };
};

/** The file stores the seed fields. The key is derived, never stored. */
const toCatalogFilePermission = (permission) => {
    const resource_code = asCoreResource(permission.resource_code);
    return {
        product_code: permission.product_code,
        resource_code,
        resource: resource_code,
        resource_name: asCoreResource(permission.resource_name || resource_code),
        action_code: permission.action_code,
        description: /guacamole/i.test(permission.description || '')
            ? `${permission.product_code}.${resource_code}.${permission.action_code}`
            : (permission.description || ''),
        is_enabled: permission.is_enabled ?? true,
        product_name: permission.product_name || '',
    };
};

/**
 * Fetch the full catalog from the CyberSIO identity service.
 * Never throws — the caller decides what to do with a failure.
 */
export const fetchPermissionCatalog = async () => {
    const startedAt = Date.now();

    if (!isCybersioPeerConfigured()) {
        const durationMs = Date.now() - startedAt;
        console.warn(
            `[PermissionSeed] cybersio GET ${PERMISSIONS_BATCH_PATH} status=503 duration=${durationMs}ms count=0 outcome=skipped error="CYBERSIO_API_URL is not configured"`
        );
        return {
            ok: false,
            status: 503,
            durationMs,
            error: 'CYBERSIO_API_URL is not configured',
        };
    }

    try {
        const response = await cybersioV2Request({
            method: 'GET',
            path: PERMISSIONS_BATCH_PATH,
            timeout: 20000,
        });

        const durationMs = Date.now() - startedAt;
        const status = response?.status ?? 0;

        if (status >= 200 && status < 300) {
            const rows = extractPermissionRows(response?.data);
            const permissions = rows
                .map(normalizePermission)
                .filter((permission) => permission.permission_key || permission.resource_code)
                // The catalog file holds this product's permissions only.
                .filter(
                    (permission) =>
                        String(permission.product_code || '').toLowerCase() === OWNED_PRODUCT_CODE
                );

            console.log(
                `[PermissionSeed] cybersio GET ${PERMISSIONS_BATCH_PATH} status=${status} duration=${durationMs}ms count=${permissions.length} outcome=success`
            );

            return { ok: true, status, durationMs, permissions };
        }

        const error = extractErrorMessage(response?.data);
        console.error(
            `[PermissionSeed] cybersio GET ${PERMISSIONS_BATCH_PATH} status=${status} duration=${durationMs}ms count=0 outcome=failed error="${error}"`
        );

        return { ok: false, status, durationMs, error };
    } catch (error) {
        const durationMs = Date.now() - startedAt;
        const status = error?.status || 0;
        const message = error?.message || 'Unknown error';

        console.error(
            `[PermissionSeed] cybersio GET ${PERMISSIONS_BATCH_PATH} status=${status} duration=${durationMs}ms count=0 outcome=failed error="${message}"`
        );

        return { ok: false, status, durationMs, error: message };
    }
};

/**
 * Persist the catalog next to the backend so it survives a restart.
 * Written to a temp file and renamed, so a crash mid-write cannot leave a
 * half-written catalog behind.
 */
export const writeCatalogFile = (permissions = [], meta = {}) => {
    const target = catalogFilePath();

    // Keep administer + roles/permissions/profiles in the file so the list UI shows them.
    const owned = withRequiredCatalogPermissions(permissions);

    const payload = {
        seeded_at: new Date().toISOString(),
        source: PERMISSIONS_BATCH_PATH,
        product_code: OWNED_PRODUCT_CODE,
        product_name: 'tbPAM',
        count: owned.length,
        ...meta,
        permissions: owned.map(toCatalogFilePermission),
    };

    try {
        fs.mkdirSync(path.dirname(target), { recursive: true });

        const tempFile = `${target}.${process.pid}.tmp`;
        fs.writeFileSync(tempFile, JSON.stringify(payload, null, 2), 'utf8');
        fs.renameSync(tempFile, target);

        console.log(`[PermissionSeed] catalog file written path=${target} count=${owned.length}`);

        return { ok: true, path: target, count: owned.length };
    } catch (error) {
        console.error(
            `[PermissionSeed] catalog file write failed path=${target} error="${error?.message || 'Unknown error'}"`
        );
        return { ok: false, path: target, error: error?.message };
    }
};

/**
 * Read the last good catalog from disk.
 */
const permissionKeyAliases = (raw) => {
    const norm = normalizePermission(raw);
    return [
        norm.permission_key,
        norm.description,
        `${norm.product_code}.${norm.resource_code}.${norm.action_code}`,
    ]
        .map((value) => String(value || '').trim().toLowerCase())
        .filter(Boolean);
};

/** Local catalog row for a logical key (e.g. tbpam.administer). */
export const findCatalogPermissionRow = (wantedKey) => {
    const wanted = String(wantedKey || '').trim().toLowerCase();
    if (!wanted) return null;
    const file = readCatalogFile();
    if (!file?.permissions?.length) return null;
    return (
        file.permissions.find((row) => permissionKeyAliases(row).includes(wanted))
        || file.permissions.find(
            (row) =>
                String(row?.resource_code || '').toLowerCase() === 'administer'
                && wanted.includes('administer'),
        )
        || null
    );
};

/** Same shape as POST /v2/api/permissions/batch (Role UI assigns permissionIds from IAM after this exists). */
export const toBatchCreatePermission = (catalogRow) => {
    const row = normalizePermission(catalogRow);
    const resourceCode = asCoreResource(row.resource_code);
    return {
        productCode: row.product_code,
        resourceCode,
        resource: resourceCode,
        resourceName: asCoreResource(row.resource_name || resourceCode),
        actionCode: row.action_code,
        description: row.description || `${row.product_code}.${resourceCode}.${row.action_code}`,
    };
};

export const pushPermissionsBatch = async (catalogRows) => {
    if (!catalogRows?.length || !isCybersioPeerConfigured()) {
        return { ok: false, status: 0 };
    }
    const body = { permissions: catalogRows.map((row) => toBatchCreatePermission(row)) };
    const response = await cybersioV2Request({
        method: 'POST',
        path: PERMISSIONS_BATCH_PATH,
        body,
        includeServiceKey: true,
    });
    const status = response?.status ?? 0;
    const errors = response?.data?.data?.errors ?? response?.data?.errors ?? [];
    const conflicts = errors.filter((item) => item?.code === 'CONFLICT').length;
    const ok = (status >= 200 && status < 300) || (status === 400 && conflicts === errors.length);
    return { ok, status, data: response?.data };
};

export const readCatalogFile = () => {
    const target = catalogFilePath();

    try {
        if (!fs.existsSync(target)) {
            return null;
        }

        const parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
        const permissions = withRequiredCatalogPermissions(parsed?.permissions);

        return {
            permissions,
            seededAt: parsed?.seeded_at ?? null,
            path: target,
        };
    } catch (error) {
        console.error(
            `[PermissionSeed] catalog file read failed path=${target} error="${error?.message || 'Unknown error'}"`
        );
        return null;
    }
};

/**
 * Seed this product's permissions into CyberSIO.
 *
 * POST /v2/api/permissions/batch accepts the `x-auth-v2-service-key` header
 * instead of an access token, and takes at most 100 permissions per call.
 * Permissions that already exist come back in `errors`; created ones in
 * `created`. Either way the local catalog file is the source of truth.
 */
export const pushPermissionCatalog = async ({ trigger = 'backend-restart' } = {}) => {
    const file = readCatalogFile();
    const permissions = withRequiredCatalogPermissions(file?.permissions).filter(
        (permission) => permission.resource_code && permission.action_code
    );

    if (!permissions.length) {
        console.warn(
            `[PermissionSeed] cybersio POST ${PERMISSIONS_BATCH_PATH} skipped trigger=${trigger} reason=no_${OWNED_PRODUCT_CODE}_permissions_in_catalog_file`
        );
        return { ok: false, skipped: true, count: 0, created: 0, errors: 0 };
    }

    const chunks = [];
    for (let index = 0; index < permissions.length; index += SEED_CHUNK_SIZE) {
        chunks.push(permissions.slice(index, index + SEED_CHUNK_SIZE));
    }

    let created = 0;
    let errorCount = 0;
    let conflictCount = 0;
    let lastStatus = 0;
    let synced = false;

    for (let index = 0; index < chunks.length; index += 1) {
        const body = {
            permissions: chunks[index].map((permission) => {
                const resourceCode = asCoreResource(permission.resource_code);
                return {
                    productCode: permission.product_code,
                    resourceCode,
                    resource: resourceCode,
                    resourceName: asCoreResource(permission.resource_name || resourceCode),
                    actionCode: permission.action_code,
                    description: /guacamole/i.test(permission.description || '')
                        ? `${permission.product_code}.${resourceCode}.${permission.action_code}`
                        : (permission.description || ''),
                };
            }),
        };

        const startedAt = Date.now();
        try {
            const response = await cybersioV2Request({
                method: 'POST',
                path: PERMISSIONS_BATCH_PATH,
                body,
                timeout: 30000,
            });

            const durationMs = Date.now() - startedAt;
            lastStatus = response?.status ?? 0;

            const payload = response?.data?.data || {};
            const chunkErrors = Array.isArray(payload.errors) ? payload.errors : [];
            const createdCount = payload.createdCount ?? 0;
            // "Permission already exists" means the catalog is already in sync —
            // not a failure. The endpoint answers 400 when every item conflicts.
            const conflicts = chunkErrors.filter((item) => item?.code === 'CONFLICT').length;
            const failures = chunkErrors.length - conflicts;

            if (lastStatus >= 200 && lastStatus < 300) {
                created += createdCount;
                conflictCount += conflicts;
                errorCount += failures;
                console.log(
                    `[PermissionSeed] cybersio POST ${PERMISSIONS_BATCH_PATH} status=${lastStatus} chunk=${index + 1}/${chunks.length} created=${createdCount} conflicts=${conflicts} errors=${failures} duration=${durationMs}ms`
                );
                continue;
            }

            if (response?.data?.success === true && failures === 0) {
                // 400 with only conflicts: catalog already in sync.
                conflictCount += conflicts;
                errorCount += failures;
                synced = true;
                console.log(
                    `[PermissionSeed] cybersio POST ${PERMISSIONS_BATCH_PATH} status=${lastStatus} chunk=${index + 1}/${chunks.length} created=0 conflicts=${conflicts} errors=0 duration=${durationMs}ms outcome=already_in_sync`
                );
                continue;
            }

            const error =
                chunkErrors[0]?.message ||
                extractErrorMessage(response?.data) ||
                `HTTP ${lastStatus}`;
            errorCount += Math.max(failures, chunkErrors.length || body.permissions.length);
            console.error(
                `[PermissionSeed] cybersio POST ${PERMISSIONS_BATCH_PATH} status=${lastStatus} chunk=${index + 1}/${chunks.length} created=${createdCount} conflicts=${conflicts} errors=${failures} duration=${durationMs}ms outcome=failed error="${error}"`
            );
        } catch (error) {
            const durationMs = Date.now() - startedAt;
            lastStatus = error?.status || 0;
            errorCount += body.permissions.length;
            console.error(
                `[PermissionSeed] cybersio POST ${PERMISSIONS_BATCH_PATH} status=${lastStatus} chunk=${index + 1}/${chunks.length} duration=${durationMs}ms outcome=failed error="${error?.message || 'Unknown error'}"`
            );
        }
    }

    const outcome = errorCount === 0 ? (created > 0 ? 'success' : 'already_in_sync') : 'failed';
    console.log(
        `[PermissionSeed] SEED ${outcome.toUpperCase()} trigger=${trigger} permissions=${permissions.length} created=${created} already_present=${conflictCount} errors=${errorCount}`
    );

    return {
        ok: errorCount === 0 && (created > 0 || conflictCount > 0 || permissions.length === 0),
        status: lastStatus,
        count: permissions.length,
        created,
        conflicts: conflictCount,
        errors: errorCount,
    };
};

/**
 * Seed the catalog on restart.
 *
 * 1. Refresh the catalog file from CyberSIO (best effort — keeps the file
 *    current when the identity service allows the service key on the read).
 * 2. Seed this product's permissions from that file into CyberSIO via
 *    POST /v2/api/permissions/batch.
 *
 * A failure in either step is never fatal: the previously seeded catalog stays
 * in place and the backend keeps serving it.
 */
export const seedPermissionCatalog = async ({ trigger = 'backend-restart' } = {}) => {
    console.log(`[PermissionSeed] started trigger=${trigger} endpoint=${PERMISSIONS_BATCH_PATH}`);

    const pull = await fetchPermissionCatalog();

    catalogState.lastStatus = pull.status;
    catalogState.lastDurationMs = pull.durationMs;

    if (pull.ok) {
        const merged = withRequiredCatalogPermissions(pull.permissions);
        catalogState.permissions = merged;
        catalogState.seededAt = new Date().toISOString();
        catalogState.source = PERMISSIONS_BATCH_PATH;
        catalogState.lastError = null;

        const written = writeCatalogFile(merged, { trigger });

        console.log(
            `[PermissionSeed] refreshed trigger=${trigger} status=${pull.status} count=${merged.length} duration=${pull.durationMs}ms file=${written.ok ? written.path : 'write-failed'}`
        );
    } else {
        catalogState.lastError = pull.error;
        console.warn(
            `[PermissionSeed] refresh failed trigger=${trigger} status=${pull.status} kept_previous=${catalogState.permissions.length}`
        );
    }

    const push = await pushPermissionCatalog({ trigger });

    return {
        ok: push.ok,
        status: push.status,
        pull: {
            ok: pull.ok,
            status: pull.status,
            count: pull.permissions?.length ?? 0,
            error: pull.error,
        },
        push: {
            ok: push.ok,
            status: push.status,
            count: push.count,
            created: push.created,
            conflicts: push.conflicts,
            errors: push.errors,
        },
        file: CATALOG_FILE_PATH,
        keptPrevious: catalogState.permissions.length,
    };
};

/**
 * Startup hook — runs on every backend restart.
 *
 * The last good catalog is loaded from disk first so the API can answer
 * immediately, then the live catalog is pulled in the background. A CyberSIO
 * outage therefore never blocks startup.
 */
export const seedPermissionCatalogOnStartup = ({ trigger = 'backend-restart' } = {}) => {
    const cached = readCatalogFile();

    if (cached?.permissions?.length) {
        catalogState.permissions = cached.permissions;
        catalogState.seededAt = cached.seededAt;
        catalogState.source = 'catalog-file';
        console.log(
            `[PermissionSeed] cached catalog loaded count=${cached.permissions.length} seeded_at=${cached.seededAt || 'unknown'}`
        );
    } else {
        console.log('[PermissionSeed] no cached catalog found — starting empty');
    }

    seedPermissionCatalog({ trigger }).catch((error) => {
        catalogState.lastError = error?.message || 'Unknown error';
        console.error(
            `[PermissionSeed] unexpected failure trigger=${trigger} error="${error?.message || 'Unknown error'}"`
        );
    });
};

export const getCatalogMeta = () => ({
    count: catalogState.permissions.length,
    seededAt: catalogState.seededAt,
    source: catalogState.source,
    lastStatus: catalogState.lastStatus,
    lastError: catalogState.lastError,
    lastDurationMs: catalogState.lastDurationMs,
    file: catalogFilePath(),
});

/**
 * Read-only, filtered, paginated view over the seeded catalog.
 */
export const listPermissions = ({
    page = 0,
    limit = 15,
    search = '',
    product = '',
    status = 'all',
} = {}) => {
    let rows = catalogState.permissions;

    const productFilter = String(product || '').trim().toLowerCase();
    if (productFilter && productFilter !== 'all') {
        rows = rows.filter(
            (permission) => String(permission.product_code || '').toLowerCase() === productFilter
        );
    }

    const statusFilter = String(status || 'all').trim().toLowerCase();
    if (statusFilter === 'active') {
        rows = rows.filter((permission) => permission.is_enabled === true);
    } else if (statusFilter === 'disabled') {
        rows = rows.filter((permission) => permission.is_enabled !== true);
    }

    const needle = String(search || '').trim().toLowerCase();
    if (needle) {
        rows = rows.filter((permission) =>
            SEARCHABLE_FIELDS.some((field) =>
                String(permission[field] ?? '').toLowerCase().includes(needle)
            )
        );
    }

    const totalRecords = rows.length;
    const totalPages = Math.ceil(totalRecords / limit);
    const currentPage = page;
    const startIndex = currentPage * limit;

    return {
        data: rows.slice(startIndex, startIndex + limit),
        pagination: {
            totalRecords,
            totalPages,
            currentPage,
            limit,
            hasNextPage: currentPage + 1 < totalPages,
            hasPreviousPage: currentPage > 0,
        },
    };
};

/** Test helper — resets the in-memory catalog. */
export const resetCatalogState = () => {
    catalogState.permissions = [];
    catalogState.seededAt = null;
    catalogState.source = null;
    catalogState.lastStatus = null;
    catalogState.lastError = null;
    catalogState.lastDurationMs = null;
};
