import { describe, expect, it, jest, beforeEach } from '@jest/globals';

const mockQuery = jest.fn();
const mockListReadableConnectionIds = jest.fn();
const mockUserCanReadConnection = jest.fn();
const mockGetSystemAccessFlags = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
    query: mockQuery,
}));

await jest.unstable_mockModule('../../src/helpers/guacamoleSystemPermission.js', () => ({
    getSystemAccessFlags: mockGetSystemAccessFlags,
}));

await jest.unstable_mockModule('../../src/services/connectionAssetsService.js', () => ({
    listConnectionAssets: jest.fn().mockResolvedValue([]),
}));

await jest.unstable_mockModule('../../src/services/connectionAccessService.js', () => ({
    listReadableConnectionIds: mockListReadableConnectionIds,
    userCanReadConnection: mockUserCanReadConnection,
}));

await jest.unstable_mockModule('../../src/services/service.js', () => ({
    service: {
        assignConnectionToUser: jest.fn(),
    },
}));

const { assetRequestService } = await import('../../src/services/assetRequestService.js');

/** Calendar day N days from today, so the "cannot be before today" guard never trips. */
const futureDay = (daysFromToday) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromToday);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const approvedRow = (overrides = {}) => ({
    id: 7,
    asset_id: '42',
    asset_name: 'prod-db-01',
    description: 'Quarterly audit',
    username: 'alice',
    role: 'user',
    type: 'Asset',
    command: null,
    start_date: futureDay(1),
    end_date: futureDay(5),
    priority: 'medium',
    status: 'approved',
    comment: null,
    grant_executed: true,
    revoke_executed: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
});

/**
 * Route the mocked query by statement kind and capture the INSERT parameters.
 */
const stubQueries = ({ inserted = [], rows = [] } = {}) => {
    mockQuery.mockImplementation(async (sql, params) => {
        if (sql.includes('INSERT INTO asset_requests')) {
            inserted.push(params);
            return {
                rows: [
                    {
                        id: 1,
                        asset_id: params[0],
                        asset_name: params[1],
                        description: params[2],
                        username: params[3],
                        role: params[4],
                        type: params[5],
                        command: params[6],
                        start_date: params[7],
                        end_date: params[8],
                        priority: params[9],
                        status: params[10],
                        comment: params[11],
                    },
                ],
            };
        }
        if (sql.includes('INSERT INTO asset_request_workflow_logs')) {
            return { rows: [] };
        }
        if (sql.includes('COUNT(*)')) {
            return { rows: [{ count: String(rows.length) }] };
        }
        if (sql.includes('FROM asset_requests')) {
            return { rows };
        }
        return { rows: [] };
    });
};

const createRequest = (body) =>
    assetRequestService.createRequest(
        {
            asset_id: '42',
            asset_name: 'prod-db-01',
            description: 'Quarterly audit',
            priority: 'medium',
            status: 'pending',
            type: 'Asset',
            ...body,
        },
        { username: 'alice', role: 'user' },
    );

describe('assetRequestService — access window dates', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockListReadableConnectionIds.mockResolvedValue([]);
        mockUserCanReadConnection.mockResolvedValue(false);
        mockGetSystemAccessFlags.mockResolvedValue({ bypass: false, isAdmin: false });
    });

    it('stores a 1 Dec → 4 Dec request as 1 Dec → 4 Dec', async () => {
        const inserted = [];
        stubQueries({ inserted });

        const start = futureDay(10);
        const end = futureDay(13);

        const result = await createRequest({ start_date: start, end_date: end });

        expect(result.status).toBe(201);
        expect(inserted).toHaveLength(1);
        // start_date and end_date are the 8th and 9th INSERT parameters.
        expect(inserted[0][7]).toBe(start);
        expect(inserted[0][8]).toBe(end);
    });

    it('does not shift the end date a day forward for a legacy UTC end-of-day payload', async () => {
        const inserted = [];
        stubQueries({ inserted });

        const start = futureDay(10);
        const end = futureDay(13);

        const result = await createRequest({
            start_date: `${start}T00:00:00.000Z`,
            end_date: `${end}T23:59:59.999Z`,
        });

        expect(result.status).toBe(201);
        expect(inserted[0][7]).toBe(start);
        expect(inserted[0][8]).toBe(end);
        expect(inserted[0][8]).not.toBe(futureDay(14));
    });

    it('returns the access window as plain calendar days', async () => {
        const inserted = [];
        stubQueries({ inserted });

        const start = futureDay(10);
        const end = futureDay(13);

        const result = await createRequest({ start_date: start, end_date: end });

        expect(result.data.start_date).toBe(start);
        expect(result.data.end_date).toBe(end);
        expect(typeof result.data.end_date).toBe('string');
    });
});

describe('assetRequestService — revoked asset permissions', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockListReadableConnectionIds.mockResolvedValue([]);
        mockUserCanReadConnection.mockResolvedValue(false);
        mockGetSystemAccessFlags.mockResolvedValue({ bypass: false, isAdmin: false });
    });

    it('marks an approved request as revoked when the asset permission was removed', async () => {
        // Alice holds READ on asset 99 but not on the requested asset 42.
        mockListReadableConnectionIds.mockResolvedValue([99]);

        stubQueries({ rows: [approvedRow()] });

        const result = await assetRequestService.getRequests({
            username: 'alice',
            page: 0,
            limit: 10,
        });

        expect(result.data[0].status).toBe('approved');
        expect(result.data[0].permission_revoked).toBe(true);
        expect(result.data[0].effective_status).toBe('revoked');
    });

    it('keeps an approved request as approved while the asset permission exists', async () => {
        mockListReadableConnectionIds.mockResolvedValue([42]);

        stubQueries({ rows: [approvedRow()] });

        const result = await assetRequestService.getRequests({
            username: 'alice',
            page: 0,
            limit: 10,
        });

        expect(result.data[0].permission_revoked).toBeUndefined();
        expect(result.data[0].effective_status).toBe('approved');
    });

    it('reports no access for an approved request whose permission was removed', async () => {
        stubQueries({ rows: [approvedRow()] });

        const result = await assetRequestService.checkAssetAccess({
            username: 'alice',
            asset_id: '42',
        });

        expect(result.data.allowed).toBe(false);
        expect(result.data.source).toBe('asset_request_permission_missing');
        expect(result.data.permission_revoked).toBe(true);
    });

    it('never marks an administrator as revoked — they reach every asset', async () => {
        mockGetSystemAccessFlags.mockResolvedValue({ bypass: true, isAdmin: true });
        mockListReadableConnectionIds.mockResolvedValue([]);

        stubQueries({ rows: [approvedRow()] });

        const result = await assetRequestService.getRequests({
            username: 'alice',
            page: 0,
            limit: 10,
        });

        expect(result.data[0].permission_revoked).toBeUndefined();
        expect(result.data[0].effective_status).toBe('approved');
    });

    it('allows a new request when the approved request lost its permission', async () => {
        const inserted = [];
        stubQueries({ inserted });

        const result = await createRequest({
            start_date: futureDay(10),
            end_date: futureDay(13),
        });

        expect(result.status).toBe(201);
        expect(inserted).toHaveLength(1);
    });
});
