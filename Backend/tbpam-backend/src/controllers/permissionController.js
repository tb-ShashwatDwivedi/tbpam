/**
 * Read-only endpoints for the tbPAM permission catalog.
 *
 * The catalog is seeded from the CyberSIO identity service on backend restart
 * (see services/permissionCatalogService.js). Permissions are never created,
 * updated or deleted from tbPAM.
 */

import { listPermissions, getCatalogMeta } from '../services/permissionCatalogService.js';

const toPositiveInt = (value, fallback) => {
    const parsed = parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return fallback;
    return parsed;
};

export const permissionController = {
    /**
     * GET /v1/tbpam/permissions
     * Query: page, limit, search, product, status (all | active | disabled)
     */
    listPermissions: (req, res) => {
        const query = req?.query || {};

        const limit = Math.min(toPositiveInt(query.limit, 15), 1000);
        const page = toPositiveInt(query.page, 0);

        const { data, pagination } = listPermissions({
            page,
            limit,
            search: query.search ?? '',
            product: query.product ?? '',
            status: query.status ?? 'all',
        });

        return res.status(200).json({
            status: 200,
            success: true,
            message: 'Fetched data successfully',
            data,
            totalCount: pagination.totalRecords,
            pagination,
            catalog: getCatalogMeta(),
        });
    },
};
