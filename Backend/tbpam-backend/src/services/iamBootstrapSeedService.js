/**
 * Idempotent IAM bootstrap on backend restart (after permission catalog seed):
 * 1) Ensures tbPAM Admin role via POST /v2/api/roles/by-permission-keys (after permission catalog seed).
 */

import fs from 'fs';
import path from 'path';
import {
    cybersioV2Request,
    isCybersioPeerConfigured,
    isCybersioServiceKeyConfigured,
} from './cybersioInternalClient.js';
import { TBPAM_ADMINISTER_KEYS } from '../helpers/guacamoleRbac.js';
import {
    findCatalogPermissionRow,
    pushPermissionsBatch,
    seedPermissionCatalog,
} from './permissionCatalogService.js';

const IAM_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const BOOTSTRAP_FILE = path.join(process.cwd(), 'data', 'iam-bootstrap.json');

const bootstrapEnabled = () => process.env.TBPAM_IAM_BOOTSTRAP !== 'false';

const readBootstrapConfig = () => {
    try {
        const raw = fs.readFileSync(BOOTSTRAP_FILE, 'utf8');
        return JSON.parse(raw);
    } catch {
        return {
            product_code: 'tbpam',
            role: {
                name: 'tbPAM Admin',
                legacy_names: ['tbPAM Administrator', 'tbpam-admin'],
                description: 'Platform administrator — tbpam.administer.',
            },
            permission_key: 'tbpam.administer',
        };
    }
};

const listItems = (body) => {
    const root = body?.data ?? body;
    if (Array.isArray(root)) return root;
    if (Array.isArray(root?.data)) return root.data;
    if (Array.isArray(root?.items)) return root.items;
    return [];
};

const recordId = (row) => row?.id ?? row?.roleId ?? row?.profileId ?? row?.userId;

/** POST /roles/by-permission-keys returns `data.created[{ tenantId, roleId }, …]`, not a single `id`. */
const roleFromByPermissionKeysResponse = (body, roleName = '') => {
    const data = body?.data ?? body;
    if (!data || typeof data !== 'object') return null;

    const created = Array.isArray(data.created) ? data.created : [];
    const skipped = Array.isArray(data.skipped) ? data.skipped : [];
    const pick = created.find((row) => recordId(row)) ?? skipped.find((row) => recordId(row));
    const roleId = pick ? recordId(pick) : recordId(data);

    return {
        ...(roleId ? { id: roleId, roleId } : {}),
        name: data.name ?? roleName,
        tenantId: pick?.tenantId,
        tenantCount: data.tenantCount,
    };
};

const permissionKeyOf = (row) => {
    const product = row?.productCode ?? row?.product_code ?? '';
    const resource = row?.resourceCode ?? row?.resource_code ?? row?.resource ?? '';
    const action = row?.actionCode ?? row?.action_code ?? '';
    const derived = [product, resource, action].filter(Boolean).join('.');
    let key =
        row?.permission_key
        ?? row?.permissionKey
        ?? row?.code
        ?? row?.description
        ?? derived;
    if (
        key === 'tbpam.administer.administer'
        || key === 'tbpam.administer.administrator'
        || (String(resource).toLowerCase() === 'administer' && String(product).toLowerCase() === 'tbpam')
    ) {
        key = 'tbpam.administer.administer';
    }
    return String(key || derived).trim();
};

const permissionRowMatchesKey = (row, wantedKey) => {
    const wanted = String(wantedKey || '').trim().toLowerCase();
    const aliases = new Set(
        [permissionKeyOf(row), row?.description, wantedKey]
            .map((value) => String(value || '').trim().toLowerCase())
            .filter(Boolean),
    );
    for (const key of TBPAM_ADMINISTER_KEYS) {
        if (wanted === key.toLowerCase()) aliases.add(key.toLowerCase());
    }
    return aliases.has(wanted);
};

const hasIamBootstrapAuth = () =>
    Boolean(String(process.env.CYBERSIO_SERVICE_TOKEN || '').trim())
    || isCybersioServiceKeyConfigured();

const v2Call = async ({ method, path: apiPath, body }) => {
    if (!hasIamBootstrapAuth()) {
        return { status: 503, data: { message: 'CYBERSIO_SERVICE_TOKEN or CYBERSIO_SERVICE_KEY required' } };
    }
    return cybersioV2Request({
        method,
        path: apiPath,
        body,
        includeServiceKey: isCybersioServiceKeyConfigured(),
    });
};

const namesMatch = (rowName, wanted) =>
    String(rowName || '').trim().toLowerCase() === String(wanted || '').trim().toLowerCase();

const findByName = async (collectionPath, name, productCode) => {
    const params = new URLSearchParams({
        page: '0',
        limit: '50',
        search: name,
        product: productCode,
        productCode,
    });
    const response = await v2Call({ method: 'GET', path: `/v2/api/${collectionPath}?${params}` });
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return null;
    return listItems(response?.data).find((row) => namesMatch(row?.name, name));
};

const findRoleByConfig = async (config, productCode) => {
    const primary = config?.role?.name;
    const legacy = Array.isArray(config?.role?.legacy_names) ? config.role.legacy_names : [];
    for (const name of [primary, ...legacy].filter(Boolean)) {
        const row = await findByName('roles', name, productCode);
        if (row) return row;
    }
    return null;
};

const findPermissionIdInIam = async (productCode, permissionKey) => {
    for (const search of ['administer', 'administrator', '']) {
        for (let page = 0; page < 5; page += 1) {
            const params = new URLSearchParams({
                page: String(page),
                limit: '500',
                product: productCode,
                productCode,
            });
            if (search) params.set('search', search);
            const response = await v2Call({ method: 'GET', path: `/v2/api/permissions?${params}` });
            const status = response?.status ?? 0;
            if (status < 200 || status >= 300) break;
            const items = listItems(response?.data);
            const row = items.find((item) => permissionRowMatchesKey(item, permissionKey));
            if (row) return recordId(row);
            if (items.length < 500) break;
        }
    }
    return null;
};

const ensurePermissionIdsForKeys = async (config) => {
    const productCode = config.product_code || 'tbpam';
    const keys = Array.isArray(config.permission_keys) && config.permission_keys.length
        ? config.permission_keys
        : [config.permission_key || 'tbpam.administer'];
    const ids = [];

    for (const key of keys) {
        let id = await findPermissionIdInIam(productCode, key);
        if (!id) {
            const catalogRow = findCatalogPermissionRow(key);
            if (catalogRow) {
                const pushed = await pushPermissionsBatch([catalogRow]);
                if (pushed.ok) {
                    console.log(`[IamRoleSeed] pushed catalog permission for key=${key} status=${pushed.status}`);
                }
                id = await findPermissionIdInIam(productCode, key);
            }
        }
        if (id) ids.push(id);
    }
    return [...new Set(ids.map(String))];
};

const seedPermissionKeys = (config) => {
    const keys = Array.isArray(config.permission_keys) && config.permission_keys.length
        ? config.permission_keys
        : ['tbpam.administer.administer'];
    return [...new Set(keys.map((key) => String(key || '').trim()).filter(Boolean))];
};

const seedProductName = (config) =>
    String(config.product_name || config.productName || 'tbpam').trim() || 'tbpam';

const iamErrorMessage = (body) =>
    body?.message
    ?? body?.data?.message
    ?? body?.error?.message
    ?? '';

/** Optional batch push from local catalog only — does not alter permissions.json shape. */
const ensurePermissionKeysForRoleSeed = async (config) => {
    const keys = seedPermissionKeys(config);
    const rows = keys.map((key) => findCatalogPermissionRow(key)).filter(Boolean);
    if (!rows.length) return true;
    const pushed = await pushPermissionsBatch(rows);
    if (!pushed.ok) {
        console.warn(`[IamRoleSeed] permission batch push status=${pushed.status} (CYBERSIO_API_URL)`);
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
    return pushed.ok;
};

/** CyberSIO POST /v2/api/roles/by-permission-keys — same shape as automation curl. */
const roleByPermissionKeysPayload = (config) => {
    const { name, description } = config.role;
    return {
        productName: seedProductName(config),
        name,
        description,
        status: 'active',
        permissionKeys: seedPermissionKeys(config),
    };
};

/** POST/PATCH role with permissionIds payload — same idempotent pattern as permission catalog seed. */
export const seedIamAdminRole = async ({ trigger = 'backend-restart', config: configIn } = {}) => {
    if (!bootstrapEnabled()) {
        console.log(`[IamRoleSeed] skipped trigger=${trigger} reason=disabled`);
        return { ok: false, skipped: true, reason: 'disabled' };
    }
    if (!isCybersioPeerConfigured()) {
        console.log(`[IamRoleSeed] skipped trigger=${trigger} reason=no_cybersio_peer`);
        return { ok: false, skipped: true, reason: 'cybersio' };
    }
    if (!hasIamBootstrapAuth()) {
        console.warn(
            `[IamRoleSeed] skipped trigger=${trigger} reason=missing CYBERSIO_SERVICE_TOKEN or CYBERSIO_SERVICE_KEY`,
        );
        return { ok: false, skipped: true, reason: 'iam-auth' };
    }

    const config = configIn || readBootstrapConfig();
    const productCode = config.product_code || 'tbpam';
    const permissionKeys = seedPermissionKeys(config);
    const { name, description } = config.role;
    const byKeysBody = roleByPermissionKeysPayload(config);

    await ensurePermissionKeysForRoleSeed(config);

    let role = await findRoleByConfig(config, productCode);
    if (!role) {
        const response = await v2Call({
            method: 'POST',
            path: '/v2/api/roles/by-permission-keys',
            body: byKeysBody,
        });
        const status = response?.status ?? 0;
        if (status === 409) {
            role = await findRoleByConfig(config, productCode);
        } else if (status < 200 || status >= 300) {
            const iamMsg = iamErrorMessage(response?.data);
            console.error(
                `[IamRoleSeed] failed trigger=${trigger} step=create-role-by-keys status=${status} productName=${byKeysBody.productName} keys=${permissionKeys.join(',')} iam="${iamMsg}"`,
            );
            return { ok: false, step: 'create-role-by-keys', status, body: response?.data };
        } else {
            role = roleFromByPermissionKeysResponse(response?.data, name);
        }
    }

    if (!recordId(role)) {
        role = (await findRoleByConfig(config, productCode)) || role;
    }

    if (role && recordId(role)) {
        const roleId = recordId(role);
        let patchStatus = 0;
        const patchByKeys = await v2Call({
            method: 'PATCH',
            path: `/v2/api/roles/${encodeURIComponent(roleId)}`,
            body: { name, description, status: 'active', permissionKeys },
        });
        patchStatus = patchByKeys?.status ?? 0;
        if (patchStatus < 200 || patchStatus >= 300) {
            const permissionIds = await ensurePermissionIdsForKeys(config);
            if (permissionIds.length) {
                const patchIds = await v2Call({
                    method: 'PATCH',
                    path: `/v2/api/roles/${encodeURIComponent(roleId)}`,
                    body: { permissionIds, status: 'active', name, description },
                });
                patchStatus = patchIds?.status ?? 0;
                if (patchStatus < 200 || patchStatus >= 300) {
                    console.error(`[IamRoleSeed] failed trigger=${trigger} step=patch-role status=${patchStatus}`);
                    return { ok: false, step: 'patch-role', status: patchStatus, body: patchIds?.data };
                }
            }
        }
    }

    if (!role) {
        console.warn(
            `[IamRoleSeed] deferred trigger=${trigger} reason=role_create_failed keys=${permissionKeys.join(',')}`,
        );
        return { ok: false, skipped: true, reason: 'role-missing' };
    }

    const roleId = recordId(role);
    const permissionIds = await ensurePermissionIdsForKeys(config);
    const tenantNote = role?.tenantCount > 1
        ? ` tenants=${role.tenantCount} (logged id from first created row)`
        : '';
    console.log(
        `[IamRoleSeed] ok trigger=${trigger} role="${name}" roleId=${roleId || 'n/a'} permissionKeys=${permissionKeys.join(',')}${tenantNote}`,
    );
    return { ok: true, roleId: roleId || undefined, roleName: name, permissionKeys, permissionIds };
};

export const seedIamBootstrap = async ({ trigger = 'backend-restart' } = {}) => {
    const roleStep = await seedIamAdminRole({ trigger });
    if (!roleStep.ok && !roleStep.skipped) {
        return { ok: false, ...roleStep };
    }
    if (roleStep.ok) {
        console.log(`[IamBootstrap] ok trigger=${trigger} role=${roleStep.roleName || 'tbPAM Admin'}`);
    }
    return roleStep;
};

const BOOTSTRAP_DELAY_MS = 2000;

/** Run after permission catalog seed so tbpam.administer exists in IAM with a real permissionId. */
export const seedIamBootstrapOnStartup = ({ trigger = 'backend-restart' } = {}) => {
    setTimeout(() => {
        (async () => {
            await seedPermissionCatalog({ trigger: `${trigger}-pre-role` });
            await seedIamBootstrap({ trigger });
        })().catch((error) => {
            console.error(`[IamBootstrap] unexpected failure trigger=${trigger} error="${error?.message || error}"`);
        });
    }, BOOTSTRAP_DELAY_MS);
};