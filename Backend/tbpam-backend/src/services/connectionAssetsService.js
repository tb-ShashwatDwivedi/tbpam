import { query } from '../config/db.js';
import { paginationHelper } from '../helpers/serviceHelper.js';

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
        auth_mode: row.auth_mode || null,
    };
};

const fetchConnectionAssetRows = async ({ protocol = '', authMode = '' } = {}) => {
    const conditions = [];
    const values = [];
    let idx = 1;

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

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    // Same vault/domain inference as getAuthModeSwitching (service.js)
    const sql = `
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
        )
        SELECT
            gc.connection_id,
            gc.connection_name,
            COALESCE(gc.protocol, '') AS protocol,
            COALESCE(ca.auth_mode, 'static') AS auth_mode
        FROM guacamole_connection gc
        LEFT JOIN connection_auth ca ON ca.connection_id = gc.connection_id
        ${where}
        ORDER BY gc.connection_name ASC
    `;
    return query(sql, values);
};

/**
 * List Guacamole connections from DB (replaces Guacamole /tree for UI asset lists).
 * Maps connection_id → assetId/identifier, connection_name → assetName/name, protocol from DB.
 * Optional filters: protocol (e.g. ssh), authMode (vault).
 */
export const listConnectionAssets = async ({
    page = 0,
    limit = 10,
    search = '',
    protocol = '',
    authMode = '',
} = {}) => {
    try {
        const res = await fetchConnectionAssetRows({ protocol, authMode });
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
