/**
 * Idempotent IAM bootstrap: tbPAM Administrator role + Core Admin profile +
 * guacadmin CyberSIO user with tbpam.administer (needs CYBERSIO_SERVICE_TOKEN).
 */

import fs from 'fs';
import path from 'path';
import {
    cybersioV2Request,
    isCybersioPeerConfigured,
    isCybersioServiceKeyConfigured,
} from './cybersioInternalClient.js';
import { syncGuacamoleSystemPermissions } from './guacamoleRbacSync.js';

const BOOTSTRAP_FILE = path.join(process.cwd(), 'data', 'iam-bootstrap.json');

const bootstrapEnabled = () => process.env.TBPAM_IAM_BOOTSTRAP !== 'false';

const coreAdminUsername = () =>
    String(process.env.TBPAM_CORE_API_ADMIN_USER || 'guacadmin').trim() || 'guacadmin';

const coreAdminPassword = () =>
    String(process.env.TBPAM_CORE_API_ADMIN_PASSWORD || 'Admin@123456');

const bootstrapEmail = () => {
    const fromEnv = String(process.env.TBPAM_IAM_BOOTSTRAP_EMAIL || '').trim();
    if (fromEnv) return fromEnv;
    const user = coreAdminUsername();
    return `${user}@tbpam.local`;
};

const readBootstrapConfig = () => {
    try {
        const raw = fs.readFileSync(BOOTSTRAP_FILE, 'utf8');
        return JSON.parse(raw);
    } catch {
        return {
            product_code: 'tbpam',
            role: { name: 'tbPAM Administrator', description: 'Full tbPAM access (tbpam.administer).' },
            profile: { name: 'tbPAM Core Admin', description: 'Default profile for the Guacamole service admin.' },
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

const permissionKeyOf = (row) =>
    String(row?.permission_key ?? row?.permissionKey ?? row?.description ?? '').trim();

const v2Call = async ({ method, path: apiPath, body }) => {
    const hasToken = Boolean(String(process.env.CYBERSIO_SERVICE_TOKEN || '').trim());
    if (!hasToken) {
        return { status: 503, data: { message: 'CYBERSIO_SERVICE_TOKEN is not configured' } };
    }
    return cybersioV2Request({
        method,
        path: apiPath,
        body,
        includeServiceKey: isCybersioServiceKeyConfigured(),
    });
};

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
    return listItems(response?.data).find(
        (row) => String(row?.name || '').trim().toLowerCase() === name.trim().toLowerCase(),
    );
};

const findUserByUsername = async (username) => {
    const params = new URLSearchParams({ page: '0', limit: '50', search: username });
    const response = await v2Call({ method: 'GET', path: `/v2/api/users?${params}` });
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return null;
    return listItems(response?.data).find(
        (row) => String(row?.username || '').trim().toLowerCase() === username.trim().toLowerCase(),
    );
};

const findAdministerPermissionId = async (productCode, permissionKey) => {
    const params = new URLSearchParams({ page: '0', limit: '500', product: productCode, productCode });
    const response = await v2Call({ method: 'GET', path: `/v2/api/permissions?${params}` });
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) return null;
    const key = permissionKey.toLowerCase();
    const row = listItems(response?.data).find(
        (item) => permissionKeyOf(item).toLowerCase() === key,
    );
    return row ? recordId(row) : null;
};

const ensureRole = async (config, permissionId) => {
    const productCode = config.product_code || 'tbpam';
    const { name, description } = config.role;
    let role = await findByName('roles', name, productCode);
    if (!role) {
        const response = await v2Call({
            method: 'POST',
            path: '/v2/api/roles',
            body: {
                name,
                description,
                status: 'active',
                productCode,
                permissionIds: [permissionId],
            },
        });
        const status = response?.status ?? 0;
        if (status < 200 || status >= 300) {
            return { ok: false, step: 'create-role', status, body: response?.data };
        }
        role = response?.data?.data ?? response?.data ?? null;
    } else {
        const roleId = recordId(role);
        const response = await v2Call({
            method: 'PATCH',
            path: `/v2/api/roles/${encodeURIComponent(roleId)}`,
            body: { permissionIds: [permissionId], status: 'active' },
        });
        const status = response?.status ?? 0;
        if (status < 200 || status >= 300) {
            return { ok: false, step: 'patch-role', status, body: response?.data };
        }
    }
    return { ok: true, roleId: recordId(role) };
};

const loadProfileDetail = async (profileId) => {
    const response = await v2Call({
        method: 'GET',
        path: `/v2/api/profiles/${encodeURIComponent(profileId)}`,
    });
    if ((response?.status ?? 0) < 200 || (response?.status ?? 0) >= 300) return null;
    return response?.data?.data ?? response?.data ?? null;
};

const ensureProfile = async (config, roleId, userId) => {
    const productCode = config.product_code || 'tbpam';
    const { name, description } = config.profile;
    let profile = await findByName('profiles', name, productCode);
    if (!profile) {
        const response = await v2Call({
            method: 'POST',
            path: '/v2/api/profiles',
            body: {
                name,
                description,
                status: 'active',
                productCode,
                roleIds: [roleId],
                userIds: [userId],
            },
        });
        const status = response?.status ?? 0;
        if (status < 200 || status >= 300) {
            return { ok: false, step: 'create-profile', status, body: response?.data };
        }
        return { ok: true, profileId: recordId(response?.data?.data ?? response?.data) };
    }

    const profileId = recordId(profile);
    const detail = (await loadProfileDetail(profileId)) || profile;
    const roleIds = new Set(
        (detail?.roleIds ||
            (detail?.roles || []).map((role) => recordId(role))).filter(Boolean).map(String),
    );
    roleIds.add(String(roleId));
    const userIds = new Set(
        (detail?.userIds ||
            (detail?.users || []).map((user) => recordId(user))).filter(Boolean).map(String),
    );
    userIds.add(String(userId));

    const response = await v2Call({
        method: 'PATCH',
        path: `/v2/api/profiles/${encodeURIComponent(profileId)}`,
        body: {
            roleIds: [...roleIds],
            userIds: [...userIds],
            status: 'active',
        },
    });
    const status = response?.status ?? 0;
    if (status < 200 || status >= 300) {
        return { ok: false, step: 'patch-profile', status, body: response?.data };
    }
    return { ok: true, profileId };
};

const ensureCyberSioUser = async (username) => {
    let user = await findUserByUsername(username);
    if (user) return { ok: true, userId: recordId(user), created: false };

    const response = await v2Call({
        method: 'POST',
        path: '/v2/api/users',
        body: {
            username,
            email: bootstrapEmail(),
            password: coreAdminPassword(),
            first_name: username,
            last_name: 'admin',
            status: 'active',
        },
    });
    const status = response?.status ?? 0;
    if (status === 409) {
        user = await findUserByUsername(username);
        if (user) return { ok: true, userId: recordId(user), created: false };
    }
    if (status < 200 || status >= 300) {
        return { ok: false, step: 'create-user', status, body: response?.data };
    }
    const created = response?.data?.data ?? response?.data;
    return { ok: true, userId: recordId(created), created: true };
};

export const seedIamBootstrap = async ({ trigger = 'backend-restart' } = {}) => {
    if (!bootstrapEnabled()) {
        console.log(`[IamBootstrap] skipped trigger=${trigger} reason=disabled`);
        return { ok: false, skipped: true, reason: 'disabled' };
    }
    if (!isCybersioPeerConfigured()) {
        console.log(`[IamBootstrap] skipped trigger=${trigger} reason=no_cybersio_peer`);
        return { ok: false, skipped: true, reason: 'cybersio' };
    }
    if (!String(process.env.CYBERSIO_SERVICE_TOKEN || '').trim()) {
        console.warn(
            `[IamBootstrap] skipped trigger=${trigger} reason=missing_CYBERSIO_SERVICE_TOKEN (platform super-admin JWT required for role/profile seed)`,
        );
        return { ok: false, skipped: true, reason: 'service-token' };
    }

    const config = readBootstrapConfig();
    const username = coreAdminUsername();
    const permissionKey = config.permission_key || 'tbpam.administer';

    const permissionId = await findAdministerPermissionId(config.product_code || 'tbpam', permissionKey);
    if (!permissionId) {
        console.warn(
            `[IamBootstrap] deferred trigger=${trigger} reason=permission_not_found key=${permissionKey} (run permission catalog seed first)`,
        );
        return { ok: false, skipped: true, reason: 'permission-missing' };
    }

    const userStep = await ensureCyberSioUser(username);
    if (!userStep.ok) {
        console.error(`[IamBootstrap] failed trigger=${trigger} step=${userStep.step} status=${userStep.status}`);
        return { ok: false, ...userStep };
    }

    const roleStep = await ensureRole(config, permissionId);
    if (!roleStep.ok) {
        console.error(`[IamBootstrap] failed trigger=${trigger} step=${roleStep.step} status=${roleStep.status}`);
        return { ok: false, ...roleStep };
    }

    const profileStep = await ensureProfile(config, roleStep.roleId, userStep.userId);
    if (!profileStep.ok) {
        console.error(`[IamBootstrap] failed trigger=${trigger} step=${profileStep.step} status=${profileStep.status}`);
        return { ok: false, ...profileStep };
    }

    await syncGuacamoleSystemPermissions(username, [permissionKey]);

    console.log(
        `[IamBootstrap] ok trigger=${trigger} user=${username} role=${config.role?.name} profile=${config.profile?.name} permission=${permissionKey}`,
    );
    return {
        ok: true,
        username,
        roleId: roleStep.roleId,
        profileId: profileStep.profileId,
        permissionId,
        userCreated: userStep.created,
    };
};

const BOOTSTRAP_DELAY_MS = 8000;

/** Run after permission catalog seed so tbpam.administer exists in IAM. */
export const seedIamBootstrapOnStartup = ({ trigger = 'backend-restart' } = {}) => {
    setTimeout(() => {
        seedIamBootstrap({ trigger }).catch((error) => {
            console.error(`[IamBootstrap] unexpected failure trigger=${trigger} error="${error?.message || error}"`);
        });
    }, BOOTSTRAP_DELAY_MS);
};