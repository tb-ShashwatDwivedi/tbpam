import { query } from '../config/db.js';
import { paginationHelper } from '../helpers/serviceHelper.js';
import { getSystemAccessFlags } from '../helpers/guacamoleSystemPermission.js';
import { READABLE_CONNECTION_SQL } from './connectionAccessService.js';

/** PAM-owned asset catalog (Phase 3+). Disabled until schema and sync are implemented. */
export const usePamAssetCatalog = () =>
    String(process.env.PAM_ASSET_CATALOG || '').trim().toLowerCase() === 'true';

/** Guacamole username placeholder when Asset Settings auth mode is vault */
export const VAULT_GUAC_USERNAME_PLACEHOLDER = '${tbpam_username}';

export const mapConnectionRowToAsset = (row) => {
    const assetId = String(row.connection_id);
    const assetName = row.connection_name ?? '';
    return {
        connection_id: row.connection_id,
        connection_name: assetName,
        assetId,
        assetName,
        identifier: assetId,
        name: assetName,
        protocol: row.protocol || '—',
        // Owning connection group (null = top level). The legacy /tree listing
        // dropped grouped connections entirely, so the UI could not tell a
        // top-level asset from one an admin placed inside a group.
        parentIdentifier: row.parent_id ?? null,
        auth_mode: row.auth_mode || null,
    };
};

const CONNECTION_AUTH_CTE = `
        WITH connection_auth AS (
            SELECT
                gcp.connection_id,
                CASE
                    WHEN BOOL_OR(
                        gcp.parameter_name = 'username'
                        AND gcp.parameter_value LIKE '$' || '{GUAC_USERNAME}%'
                    ) THEN 'domain'
                    WHEN BOOL_OR(
                        gcp.parameter_name = 'username'
                        AND gcp.parameter_value LIKE '$' || '{tbpam_username}%'
                    ) THEN 'vault'
                    ELSE 'static'
                END AS auth_mode
            FROM guacamole_connection_parameter gcp
            GROUP BY gcp.connection_id
        )`;

/**
 * Readable assets of a user: a READ grant on the connection itself, or a READ
 * grant on the connection group that holds it. Shared with the access check so
 * "already have access" and "visible in the asset list" can never disagree.
 */
const USER_READ_PERMISSION_EXISTS = (usernameParamRef) => READABLE_CONNECTION_SQL(usernameParamRef);

const fetchConnectionAssetRows = async ({
    protocol = '',
    authMode = '',
    eligibility = '',
    username = '',
    userScoped = false,
} = {}) => {
    const conditions = [];
    const values = [];
    let idx = 1;

    const eligNorm = String(eligibility || '').trim().toLowerCase();
    if (eligNorm === 'ssh_or_vault') {
        conditions.push(`(
            LOWER(TRIM(COALESCE(gc.protocol, ''))) = 'ssh'
            OR COALESCE(ca.auth_mode, 'static') = 'vault'
        )`);
    } else {
        const protocolTrim = String(protocol || '').trim();
        if (protocolTrim) {
            conditions.push(`LOWER(TRIM(COALESCE(gc.protocol, ''))) = LOWER($${idx})`);
            values.push(protocolTrim);
            idx += 1;
        }

        const authNorm = String(authMode || '').trim().toLowerCase();
        if (authNorm === 'vault') {
            conditions.push(`COALESCE(ca.auth_mode, 'static') = 'vault'`);
        } else if (authNorm === 'domain') {
            conditions.push(`COALESCE(ca.auth_mode, 'static') = 'domain'`);
        } else if (authNorm === 'static') {
            conditions.push(`COALESCE(ca.auth_mode, 'static') = 'static'`);
        }
    }

    if (userScoped && String(username || '').trim()) {
        conditions.push(USER_READ_PERMISSION_EXISTS(`$${idx}`));
        values.push(String(username).trim());
        idx += 1;
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    // Same vault/domain inference as getAuthModeSwitching (service.js)
    const sql = `
        ${CONNECTION_AUTH_CTE}
        SELECT
            gc.connection_id,
            gc.connection_name,
            gc.parent_id,
            COALESCE(gc.protocol, '') AS protocol,
            COALESCE(ca.auth_mode, 'static') AS auth_mode
        FROM guacamole_connection gc
        LEFT JOIN connection_auth ca ON ca.connection_id = gc.connection_id
        ${where}
        ORDER BY gc.connection_name ASC
    `;
    return query(sql, values);
};

/** SSH or vault-auth connections by id (script manager, ACL asset validation). */
export const getVaultSshConnectionsByIds = async (connectionIds = []) => {
    const ids = [...new Set(connectionIds.map((id) => Number(id)).filter(Number.isFinite))];
    if (!ids.length) return [];
    if (usePamAssetCatalog()) {
        return getVaultSshPamAssetsByIds(ids);
    }

    const sql = `
        ${CONNECTION_AUTH_CTE}
        SELECT
            gc.connection_id,
            gc.connection_name,
            NULLIF(TRIM(hp.parameter_value), '') AS hostname,
            COALESCE(
              CASE
                WHEN NULLIF(TRIM(portp.parameter_value), '') ~ '^[0-9]+$'
                THEN NULLIF(TRIM(portp.parameter_value), '')::int
                ELSE NULL
              END,
              22
            ) AS ssh_port
        FROM guacamole_connection gc
        JOIN guacamole_connection_parameter hp
          ON hp.connection_id = gc.connection_id AND hp.parameter_name = 'hostname'
        LEFT JOIN guacamole_connection_parameter portp
          ON portp.connection_id = gc.connection_id AND portp.parameter_name = 'port'
        LEFT JOIN connection_auth ca ON ca.connection_id = gc.connection_id
        WHERE gc.connection_id = ANY($1::int[])
          AND (
            LOWER(TRIM(COALESCE(gc.protocol, ''))) = 'ssh'
            OR COALESCE(ca.auth_mode, 'static') = 'vault'
          )
          AND NULLIF(TRIM(hp.parameter_value), '') IS NOT NULL
        ORDER BY gc.connection_id ASC
    `;
    const res = await query(sql, [ids]);
    return res.rows || [];
};

/**
 * List Guacamole connections from DB (replaces Guacamole /tree for UI asset lists).
 * Maps connection_id → assetId/identifier, connection_name → assetName/name, protocol from DB.
 * Optional filters: protocol (e.g. ssh), authMode (vault).
 */
export const listConnectionAssets = async (params = {}) => {
    const {
        page = 0,
        limit = 10,
        search = '',
        protocol = '',
        authMode = '',
        eligibility = '',
        username = '',
        userScoped = false,
        adminByRole = false,
    } = params;
    try {
        let applyUserScope = Boolean(userScoped && String(username || '').trim());
        if (applyUserScope) {
            const flags = await getSystemAccessFlags(username);
            // getSystemAccessFlags reports ADMINISTER as isAdmin/bypass — the
            // old flags.ADMINISTER check never matched, so administrators were
            // silently narrowed to the assets they hold an explicit grant on.
            // adminByRole carries the tbpam.administer IAM role itself, which is
            // the source of truth the Guacamole permission only mirrors.
            if (flags?.isAdmin || flags?.bypass || adminByRole) {
                applyUserScope = false;
            }
        }

        const res = await fetchConnectionAssetRows({
            protocol,
            authMode,
            eligibility,
            username,
            userScoped: applyUserScope,
        });
        const assets = (res.rows || []).map(mapConnectionRowToAsset);
        const paginatedResult = paginationHelper({
            data: assets,
            page,
            limit,
            search,
            searchable: [
                'name',
                'identifier',
                'protocol',
                'assetId',
                'assetName',
                'connection_name',
                'connection_id',
            ],
        });

        return {
            status: 200,
            success: true,
            message: 'Workbench assets retrieved successfully',
            data: {
                name: 'ROOT',
                identifier: 'ROOT',
                type: 'ORGANIZATIONAL',
                activeConnections: 0,
                childConnections: paginatedResult.data,
                childConnectionGroups: [],
                pagination: paginatedResult.pagination,
            },
        };
    } catch (error) {
        console.error('[ConnectionAssets] listConnectionAssets error:', error.message);
        return {
            status: 500,
            success: false,
            message: `Failed to retrieve workbench assets: ${error.message}`,
        };
    }
};
