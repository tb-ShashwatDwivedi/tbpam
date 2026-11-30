import { jest, describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';

// The catalog path is hardcoded to <cwd>/data/permissions.json, so the suite
// runs from a temp directory and never touches the real backend file.
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tbpam-perm-catalog-'));
const originalCwd = process.cwd();
process.chdir(tmpRoot);

const cybersioV2Request = jest.fn();
const isCybersioPeerConfigured = jest.fn(() => true);

jest.unstable_mockModule('../../src/services/cybersioInternalClient.js', () => ({
    cybersioV2Request,
    isCybersioPeerConfigured,
    cybersioInternalRequest: jest.fn(),
    isCybersioServiceKeyConfigured: jest.fn(() => true),
}));

const {
    PERMISSIONS_BATCH_PATH,
    CATALOG_FILE_PATH,
    extractPermissionRows,
    normalizePermission,
    fetchPermissionCatalog,
    writeCatalogFile,
    readCatalogFile,
    seedPermissionCatalog,
    seedPermissionCatalogOnStartup,
    listPermissions,
    getCatalogMeta,
    resetCatalogState,
    withRequiredCatalogPermissions,
} = await import('../../src/services/permissionCatalogService.js');

// administer + IAM CRUD (roles, permissions, profiles) + the two tbpam SAMPLE_ROWS
const MERGED_CATALOG_COUNT = 15;

const SAMPLE_ROWS = [
    {
        id: 'p1',
        permission_key: 'tbpam.accounts.read',
        description: 'tbpam.accounts.read',
        is_enabled: true,
        product_code: 'tbpam',
        product_name: 'tbPAM',
        resource_code: 'accounts',
        resource_name: 'accounts',
        action_code: 'read',
    },
    {
        id: 'p2',
        permission_key: 'tbpam.accounts.delete',
        description: 'tbpam.accounts.delete',
        is_enabled: false,
        product_code: 'tbpam',
        product_name: 'tbPAM',
        resource_code: 'accounts',
        resource_name: 'accounts',
        action_code: 'delete',
    },
    {
        id: 'p3',
        permission_key: 'cybersio.role.read',
        description: 'cybersio.role.read',
        is_enabled: true,
        product_code: 'cybersio',
        product_name: 'CyberSIO',
        resource_code: 'role',
        resource_name: 'role',
        action_code: 'read',
    },
];

describe('permissionCatalogService', () => {
    const catalogFile = CATALOG_FILE_PATH;

    beforeEach(() => {
        cybersioV2Request.mockReset();
        isCybersioPeerConfigured.mockReturnValue(true);
        resetCatalogState();

        fs.rmSync(catalogFile, { force: true });
    });

    afterAll(() => {
        process.chdir(originalCwd);
        fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    describe('withRequiredCatalogPermissions', () => {
        it('adds tbpam.roles / permissions / profiles and drops cybersio keys', () => {
            const merged = withRequiredCatalogPermissions(SAMPLE_ROWS);
            const keys = merged.map((row) => row.permission_key);
            expect(keys).toEqual(
                expect.arrayContaining([
                    'tbpam.administer',
                    'tbpam.role.read',
                    'tbpam.role.create',
                    'tbpam.role.update',
                    'tbpam.role.delete',
                    'tbpam.permission.read',
                    'tbpam.permission.create',
                    'tbpam.permission.update',
                    'tbpam.permission.delete',
                    'tbpam.profile.read',
                    'tbpam.profile.create',
                    'tbpam.profile.update',
                    'tbpam.profile.delete',
                    'tbpam.accounts.read',
                ]),
            );
            expect(keys.some((key) => String(key).startsWith('cybersio.'))).toBe(false);
        });
    });

    describe('extractPermissionRows', () => {
        it('reads the batch envelope', () => {
            expect(extractPermissionRows({ status: 200, totalCount: 2, data: SAMPLE_ROWS })).toHaveLength(3);
        });

        it('accepts a bare array', () => {
            expect(extractPermissionRows(SAMPLE_ROWS)).toHaveLength(3);
        });

        it('accepts alternative collection keys', () => {
            expect(extractPermissionRows({ permissions: SAMPLE_ROWS })).toHaveLength(3);
            expect(extractPermissionRows({ items: SAMPLE_ROWS })).toHaveLength(3);
            expect(extractPermissionRows({ data: { items: SAMPLE_ROWS } })).toHaveLength(3);
        });

        it('returns an empty list for an unknown shape', () => {
            expect(extractPermissionRows({ unexpected: true })).toEqual([]);
            expect(extractPermissionRows(null)).toEqual([]);
        });
    });

    describe('normalizePermission', () => {
        it('keeps the snake_case shape the UI reads', () => {
            const permission = normalizePermission(SAMPLE_ROWS[0]);
            expect(permission.permission_key).toBe('tbpam.accounts.read');
            expect(permission.product_code).toBe('tbpam');
            expect(permission.resource_code).toBe('accounts');
            expect(permission.action_code).toBe('read');
            expect(permission.is_enabled).toBe(true);
        });

        it('stores the core resource name instead of the old one', () => {
            const permission = normalizePermission({
                permission_key: 'tbpam.guacamole.create_user',
                description: 'tbpam.guacamole.create_user',
                product_code: 'tbpam',
                resource_code: 'guacamole',
                resource_name: 'guacamole',
                action_code: 'create_user',
            });
            expect(permission.resource_code).toBe('tbpamcore');
            expect(permission.permission_key).toBe('tbpam.tbpamcore.create_user');
            expect(permission.description).toBe('tbpam.tbpamcore.create_user');
            expect(JSON.stringify(permission)).not.toContain('guacamole');
        });

        it('accepts camelCase input', () => {
            const permission = normalizePermission({
                permissionKey: 'tbpam.users.read',
                productCode: 'tbpam',
                resourceCode: 'users',
                actionCode: 'read',
                isEnabled: false,
            });
            expect(permission.permission_key).toBe('tbpam.users.read');
            expect(permission.product_code).toBe('tbpam');
            expect(permission.is_enabled).toBe(false);
        });
    });

    describe('fetchPermissionCatalog', () => {
        it('returns the normalized catalog on success', async () => {
            cybersioV2Request.mockResolvedValue({
                status: 200,
                data: { status: 200, totalCount: 3, data: SAMPLE_ROWS },
            });

            const result = await fetchPermissionCatalog();

            expect(result.ok).toBe(true);
            expect(result.status).toBe(200);
            // Only this product's permissions are kept.
            expect(result.permissions).toHaveLength(2);
            expect(cybersioV2Request).toHaveBeenCalledWith(
                expect.objectContaining({ method: 'GET', path: PERMISSIONS_BATCH_PATH })
            );
        });

        it('reports a failed status without throwing', async () => {
            cybersioV2Request.mockResolvedValue({
                status: 401,
                data: { success: false, message: 'Missing access token' },
            });

            const result = await fetchPermissionCatalog();

            expect(result.ok).toBe(false);
            expect(result.status).toBe(401);
            expect(result.error).toBe('Missing access token');
        });

        it('reports a transport failure without throwing', async () => {
            cybersioV2Request.mockRejectedValue(Object.assign(new Error('ECONNREFUSED'), { status: 0 }));

            const result = await fetchPermissionCatalog();

            expect(result.ok).toBe(false);
            expect(result.error).toBe('ECONNREFUSED');
        });

        it('skips the call when the CyberSIO URL is not configured', async () => {
            isCybersioPeerConfigured.mockReturnValue(false);

            const result = await fetchPermissionCatalog();

            expect(result.ok).toBe(false);
            expect(result.status).toBe(503);
            expect(cybersioV2Request).not.toHaveBeenCalled();
        });
    });

    describe('catalog file', () => {
        it('writes and reads the catalog back', () => {
            const written = writeCatalogFile(SAMPLE_ROWS, { trigger: 'test' });
            expect(written.ok).toBe(true);
            expect(fs.existsSync(catalogFile)).toBe(true);

            const onDisk = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
            expect(onDisk.permissions[0]).not.toHaveProperty('id');
            expect(onDisk.permissions[0]).not.toHaveProperty('permission_key');

            const read = readCatalogFile();
            expect(read.permissions).toHaveLength(MERGED_CATALOG_COUNT);
            expect(read.permissions.map((row) => row.permission_key)).toEqual(
                expect.arrayContaining([
                    'tbpam.administer',
                    'tbpam.role.read',
                    'tbpam.permission.read',
                    'tbpam.profile.read',
                    'tbpam.accounts.read',
                ]),
            );
            expect(read.permissions.some((row) => row.permission_key.startsWith('cybersio.'))).toBe(false);
            expect(read.seededAt).toBeTruthy();
        });

        it('returns null when the catalog file does not exist', () => {
            expect(readCatalogFile()).toBeNull();
        });
    });

    describe('seedPermissionCatalog', () => {
        it('refreshes the in-memory catalog and writes the file', async () => {
            cybersioV2Request.mockResolvedValue({ status: 200, data: { data: SAMPLE_ROWS } });

            const result = await seedPermissionCatalog({ trigger: 'backend-restart' });

            expect(result.pull.ok).toBe(true);
            expect(result.pull.count).toBe(2);
            expect(getCatalogMeta().count).toBe(MERGED_CATALOG_COUNT);
            expect(fs.existsSync(catalogFile)).toBe(true);
        });

        it('pushes the tbpam permissions into CyberSIO with the service key', async () => {
            cybersioV2Request.mockResolvedValue({ status: 200, data: { data: SAMPLE_ROWS } });
            await seedPermissionCatalog({ trigger: 'backend-restart' });

            cybersioV2Request.mockResolvedValue({
                status: 400,
                data: {
                    success: true,
                    data: {
                        created: [],
                        errors: [{ index: 0, message: 'Permission already exists', code: 'CONFLICT' }],
                        createdCount: 0,
                        errorCount: 1,
                    },
                },
            });

            const result = await seedPermissionCatalog({ trigger: 'backend-restart' });

            expect(result.push.conflicts).toBe(1);
            expect(result.push.errors).toBe(0);
            expect(result.push.ok).toBe(true);

            const pushCall = cybersioV2Request.mock.calls.at(-1)[0];
            expect(pushCall.method).toBe('POST');
            expect(pushCall.path).toBe(PERMISSIONS_BATCH_PATH);
            expect(pushCall.body.permissions).toHaveLength(MERGED_CATALOG_COUNT);
            expect(pushCall.body.permissions[0]).toEqual({
                productCode: 'tbpam',
                resourceCode: 'administer',
                resource: 'administer',
                resourceName: 'administer',
                actionCode: 'administer',
                description: 'tbpam.administer',
            });
            expect(pushCall.body.permissions[0]).not.toHaveProperty('id');
            expect(pushCall.body.permissions[0]).not.toHaveProperty('permissionKey');
            expect(pushCall.body.permissions[0]).not.toHaveProperty('permission_key');
            /* The management-page permissions are always seeded, so they can be
               granted from the Roles screen. */
            for (const resourceCode of ['role', 'permission', 'profile']) {
                for (const actionCode of ['read', 'create', 'update', 'delete']) {
                    expect(pushCall.body.permissions).toEqual(
                        expect.arrayContaining([
                            expect.objectContaining({
                                productCode: 'tbpam',
                                resourceCode,
                                actionCode,
                                description: `tbpam.${resourceCode}.${actionCode}`,
                            }),
                        ])
                    );
                }
            }
            expect(pushCall.body.permissions).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({ productCode: 'tbpam', resourceCode: 'accounts', actionCode: 'read' }),
                ])
            );
        });

        it('keeps the previous catalog when the API call fails', async () => {
            cybersioV2Request.mockResolvedValue({ status: 200, data: { data: SAMPLE_ROWS } });
            await seedPermissionCatalog({ trigger: 'backend-restart' });

            cybersioV2Request.mockResolvedValue({
                status: 500,
                data: { message: 'boom' },
            });
            const result = await seedPermissionCatalog({ trigger: 'backend-restart' });

            expect(result.pull.ok).toBe(false);
            expect(result.pull.error).toBe('boom');
            expect(getCatalogMeta().count).toBe(MERGED_CATALOG_COUNT);
            expect(getCatalogMeta().lastError).toBe('boom');
        });
    });

    describe('seedPermissionCatalogOnStartup', () => {
        it('serves the cached catalog before the live seed completes', async () => {
            writeCatalogFile(SAMPLE_ROWS, { trigger: 'previous-restart' });

            let resolveRequest;
            cybersioV2Request.mockImplementation(
                () => new Promise((resolve) => { resolveRequest = resolve; })
            );

            seedPermissionCatalogOnStartup({ trigger: 'backend-restart' });

            // The cached catalog is available immediately.
            expect(listPermissions({ limit: 10 }).pagination.totalRecords).toBe(MERGED_CATALOG_COUNT);

            resolveRequest({ status: 200, data: { data: SAMPLE_ROWS } });
            await new Promise((resolve) => setImmediate(resolve));
        });
    });

    describe('listPermissions', () => {
        beforeEach(async () => {
            cybersioV2Request.mockResolvedValue({ status: 200, data: { data: SAMPLE_ROWS } });
            await seedPermissionCatalog({ trigger: 'test' });
        });

        it('filters by product', () => {
            const result = listPermissions({ product: 'tbpam', limit: 10 });
            expect(result.pagination.totalRecords).toBe(MERGED_CATALOG_COUNT);
        });

        it('filters by status', () => {
            expect(listPermissions({ status: 'active', limit: 10 }).pagination.totalRecords).toBe(14);
            expect(listPermissions({ status: 'disabled', limit: 10 }).pagination.totalRecords).toBe(1);
            expect(listPermissions({ status: 'all', limit: 10 }).pagination.totalRecords).toBe(MERGED_CATALOG_COUNT);
        });

        it('searches across the catalog', () => {
            expect(listPermissions({ search: 'accounts.delete', limit: 10 }).pagination.totalRecords).toBe(1);
            expect(listPermissions({ search: 'nothing-here', limit: 10 }).pagination.totalRecords).toBe(0);
        });

        it('paginates', () => {
            const page = listPermissions({ page: 0, limit: 2 });
            expect(page.data).toHaveLength(2);
            expect(page.pagination.totalRecords).toBe(MERGED_CATALOG_COUNT);
            expect(page.pagination.totalPages).toBe(8);
            expect(page.pagination.hasNextPage).toBe(true);

            const last = listPermissions({ page: 7, limit: 2 });
            expect(last.data).toHaveLength(1);
            expect(last.pagination.hasNextPage).toBe(false);
            expect(last.pagination.hasPreviousPage).toBe(true);
        });
    });
});
