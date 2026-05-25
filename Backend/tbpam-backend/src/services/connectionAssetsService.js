import { query } from '../config/db.js';
import { paginationHelper } from '../helpers/serviceHelper.js';
import { script } from '../constants/Scripts.js';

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
    };
};

/**
 * List Guacamole connections from DB (replaces Guacamole /tree for UI asset lists).
 * Maps connection_id → assetId/identifier, connection_name → assetName/name, protocol from DB.
 */
export const listConnectionAssets = async ({ page = 0, limit = 10, search = '' }) => {
    try {
        const res = await query(script.LIST_CONNECTION_ASSETS);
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
