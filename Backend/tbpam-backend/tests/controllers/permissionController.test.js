import { jest, describe, it, expect, beforeEach } from '@jest/globals';

jest.unstable_mockModule('../../src/services/permissionCatalogService.js', () => ({
    listPermissions: jest.fn(),
    getCatalogMeta: jest.fn(),
}));

const { listPermissions, getCatalogMeta } = await import(
    '../../src/services/permissionCatalogService.js'
);
const { permissionController } = await import('../../src/controllers/permissionController.js');

describe('permissionController.listPermissions', () => {
    let res;

    beforeEach(() => {
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn(),
        };

        listPermissions.mockReturnValue({
            data: [{ permission_key: 'tbpam.accounts.read' }],
            pagination: {
                totalRecords: 1,
                totalPages: 1,
                currentPage: 0,
                limit: 15,
                hasNextPage: false,
                hasPreviousPage: false,
            },
        });

        getCatalogMeta.mockReturnValue({
            count: 1,
            seededAt: '2026-11-24T00:00:00.000Z',
            source: '/v2/api/permissions/batch',
            lastStatus: 200,
            lastError: null,
            lastDurationMs: 120,
            file: '/app/data/permissions.json',
        });
    });

    it('returns the list envelope the UI table expects', async () => {
        await permissionController.listPermissions({ query: {} }, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const payload = res.json.mock.calls[0][0];
        expect(payload.status).toBe(200);
        expect(payload.success).toBe(true);
        expect(payload.data).toHaveLength(1);
        expect(payload.totalCount).toBe(1);
        expect(payload.pagination).toEqual(
            expect.objectContaining({ totalRecords: 1, currentPage: 0, limit: 15 })
        );
        expect(payload.catalog.count).toBe(1);
    });

    it('passes the query filters through to the service', async () => {
        await permissionController.listPermissions(
            { query: { page: '2', limit: '50', search: 'accounts', product: 'tbpam', status: 'active' } },
            res
        );

        expect(listPermissions).toHaveBeenCalledWith({
            page: 2,
            limit: 50,
            search: 'accounts',
            product: 'tbpam',
            status: 'active',
        });
    });

    it('falls back to safe paging values', async () => {
        await permissionController.listPermissions(
            { query: { page: 'abc', limit: '-5' } },
            res
        );

        expect(listPermissions).toHaveBeenCalledWith(
            expect.objectContaining({ page: 0, limit: 15 })
        );
    });

    it('caps the page size', async () => {
        await permissionController.listPermissions({ query: { limit: '100000' } }, res);

        expect(listPermissions).toHaveBeenCalledWith(
            expect.objectContaining({ limit: 1000 })
        );
    });
});
