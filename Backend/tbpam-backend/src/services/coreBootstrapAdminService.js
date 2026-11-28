/**
 * Ensure the Guacamole service admin (default guacadmin) exists and matches
 * TBPAM_CORE_API_ADMIN_* on every backend start — no manual psql after deploy.
 */

import crypto from 'crypto';
import axios from 'axios';
import https from 'https';
import { query, initReady } from '../config/db.js';
import { getCoreLoginOrder } from '../config/coreUrls.js';
import { putHelperFunction } from '../helpers/apiHelperFunction.js';
import { BACKEND_API } from '../constants/backend_api.js';

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const LEGACY_DEFAULT_PASSWORD = 'guacadmin';

/** Guacamole JDBC SHA-256 (matches SHA256PasswordEncryptionService). */
export const guacamolePasswordHash = (password, salt) => {
    let material = String(password ?? '');
    if (salt && salt.length) {
        material += salt.toString('hex').toUpperCase();
    }
    return crypto.createHash('sha256').update(material, 'utf8').digest();
};

const bootstrapEnabled = () => process.env.TBPAM_CORE_BOOTSTRAP_ADMIN !== 'false';

const targetUsername = () =>
    String(process.env.TBPAM_CORE_API_ADMIN_USER || 'guacadmin').trim() || 'guacadmin';

const targetPassword = () =>
    String(process.env.TBPAM_CORE_API_ADMIN_PASSWORD || 'Admin@123456');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const tryCoreLogin = async (username, password) => {
    const body = new URLSearchParams({ username, password }).toString();
    for (const core of getCoreLoginOrder()) {
        try {
            const response = await axios.post(`${core.url}/api/tokens`, body, {
                httpsAgent,
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                validateStatus: () => true,
                timeout: 15000,
            });
            const authToken = response.data?.authToken;
            if (authToken) return { ok: true, token: authToken };
        } catch {
            /* try next core */
        }
    }
    return { ok: false, token: null };
};

const adminEntityId = async (username) => {
    const res = await query(
        `SELECT entity_id FROM guacamole_entity WHERE name = $1 AND type = 'USER' LIMIT 1`,
        [username],
    );
    return res.rows[0]?.entity_id ?? null;
};

/** Insert guacadmin + ADMINISTER when schema import was skipped but tables exist. */
const ensureAdminRowInDb = async (username, password) => {
    await initReady;

    const tableRes = await query(
        `SELECT 1 FROM information_schema.tables WHERE table_name = 'guacamole_user' LIMIT 1`,
    );
    if (!tableRes.rows.length) {
        return { ok: false, reason: 'guacamole_user_missing' };
    }

    let entityId = await adminEntityId(username);
    if (!entityId) {
        const inserted = await query(
            `INSERT INTO guacamole_entity (name, type)
             SELECT $1, 'USER'
             WHERE NOT EXISTS (
               SELECT 1 FROM guacamole_entity WHERE name = $1 AND type = 'USER'
             )
             RETURNING entity_id`,
            [username],
        );
        entityId = inserted.rows[0]?.entity_id ?? (await adminEntityId(username));
    }
    if (!entityId) return { ok: false, reason: 'entity_insert_failed' };

    const userRes = await query(
        `SELECT user_id FROM guacamole_user WHERE entity_id = $1 LIMIT 1`,
        [entityId],
    );
    if (!userRes.rows.length) {
        const salt = crypto.randomBytes(32);
        const hash = guacamolePasswordHash(password, salt);
        await query(
            `INSERT INTO guacamole_user (entity_id, password_hash, password_salt, password_date)
             VALUES ($1, $2, $3, CURRENT_TIMESTAMP)`,
            [entityId, hash, salt],
        );
    } else {
        const salt = crypto.randomBytes(32);
        const hash = guacamolePasswordHash(password, salt);
        await query(
            `UPDATE guacamole_user
             SET password_hash = $2, password_salt = $3, password_date = CURRENT_TIMESTAMP
             WHERE entity_id = $1`,
            [entityId, hash, salt],
        );
    }

    const perms = [
        'CREATE_CONNECTION',
        'CREATE_CONNECTION_GROUP',
        'CREATE_SHARING_PROFILE',
        'CREATE_USER',
        'CREATE_USER_GROUP',
        'ADMINISTER',
    ];
    for (const permission of perms) {
        await query(
            `INSERT INTO guacamole_system_permission (entity_id, permission)
             SELECT $1, $2::guacamole_system_permission_type
             WHERE NOT EXISTS (
               SELECT 1 FROM guacamole_system_permission
               WHERE entity_id = $1 AND permission = $2::guacamole_system_permission_type
             )`,
            [entityId, permission],
        );
    }

    const userId = (
        await query(`SELECT user_id FROM guacamole_user WHERE entity_id = $1 LIMIT 1`, [entityId])
    ).rows[0]?.user_id;
    if (userId) {
        for (const permission of ['READ', 'UPDATE', 'ADMINISTER']) {
            await query(
                `INSERT INTO guacamole_user_permission (entity_id, affected_user_id, permission)
                 SELECT $1, $2, $3::guacamole_object_permission_type
                 WHERE NOT EXISTS (
                   SELECT 1 FROM guacamole_user_permission
                   WHERE entity_id = $1 AND affected_user_id = $2
                     AND permission = $3::guacamole_object_permission_type
                 )`,
                [entityId, userId, permission],
            );
        }
    }

    return { ok: true };
};

const setPasswordViaCoreApi = async (token, username, password) => {
    const res = await putHelperFunction({
        url: BACKEND_API.UPDATE_USER(username),
        data: { username, password },
        token,
    });
    const status = res?.status ?? 0;
    return status >= 200 && status < 300;
};

const runBootstrap = async () => {
    const username = targetUsername();
    const password = targetPassword();
    const maxAttempts = Number(process.env.TBPAM_CORE_BOOTSTRAP_RETRIES || 12);
    const delayMs = Number(process.env.TBPAM_CORE_BOOTSTRAP_RETRY_MS || 10000);

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        const ready = await tryCoreLogin(username, password);
        if (ready.ok) {
            console.log(`[CoreBootstrap] admin "${username}" OK (attempt ${attempt})`);
            return;
        }

        const legacy = await tryCoreLogin(username, LEGACY_DEFAULT_PASSWORD);
        if (legacy.ok) {
            const updated = await setPasswordViaCoreApi(legacy.token, username, password);
            if (updated) {
                console.log(
                    `[CoreBootstrap] upgraded "${username}" password from legacy default (attempt ${attempt})`,
                );
                return;
            }
        }

        const db = await ensureAdminRowInDb(username, password);
        if (db.ok) {
            const afterDb = await tryCoreLogin(username, password);
            if (afterDb.ok) {
                console.log(
                    `[CoreBootstrap] created/updated "${username}" in DB (attempt ${attempt})`,
                );
                return;
            }
        }

        if (attempt < maxAttempts) {
            console.warn(
                `[CoreBootstrap] waiting for core (attempt ${attempt}/${maxAttempts}, retry in ${delayMs}ms)`,
            );
            await sleep(delayMs);
        }
    }

    console.error(
        `[CoreBootstrap] could not verify admin "${username}" — set TBPAM_CORE_API_ADMIN_* and ensure core is up`,
    );
};

export const ensureCoreBootstrapAdminOnStartup = ({ trigger = 'backend-restart' } = {}) => {
    if (!bootstrapEnabled()) {
        console.log('[CoreBootstrap] skipped (TBPAM_CORE_BOOTSTRAP_ADMIN=false)');
        return;
    }

    console.log(`[CoreBootstrap] starting trigger=${trigger} user=${targetUsername()}`);
    runBootstrap().catch((error) => {
        console.error(`[CoreBootstrap] unexpected error: ${error?.message || error}`);
    });
};