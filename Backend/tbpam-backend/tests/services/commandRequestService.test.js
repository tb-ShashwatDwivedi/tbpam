import { jest } from '@jest/globals';
import {
  approvedCommandRequest,
  baseCommandRequestBody,
  pendingCommandRequest,
  queueQueryResults,
} from '../helpers/commandAclTestFixtures.js';

const mockQuery = jest.fn();
const mockConsolidate = jest.fn().mockResolvedValue({ superseded: 0 });
const mockSyncAcl = jest.fn().mockResolvedValue(undefined);
const mockApproveUnblock = jest.fn();
const mockIsCommandBlockedForUser = jest.fn().mockResolvedValue({
  blocked: true,
  blockedInDb: true,
  blockedInFile: false,
  dbMatches: [{ policyName: 'test-policy' }],
  fileSections: [],
});

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
}));

await jest.unstable_mockModule('../../src/services/service.js', () => ({
  service: {
    consolidateCommandRequestsForTriple: mockConsolidate,
    syncAclAfterCommandRequestChange: mockSyncAcl,
    approveCommandUnblock: mockApproveUnblock,
    isCommandBlockedForUser: mockIsCommandBlockedForUser,
  },
}));

const { commandRequestService, COMMAND_PLACEHOLDER_DATE } = await import(
  '../../src/services/commandRequestService.js'
);

describe('commandRequestService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
    mockQuery.mockResolvedValue({ rows: [] });
    mockConsolidate.mockResolvedValue({ superseded: 0 });
    mockSyncAcl.mockResolvedValue(undefined);
    mockIsCommandBlockedForUser.mockResolvedValue({
      blocked: true,
      blockedInDb: true,
      blockedInFile: false,
      dbMatches: [{ policyName: 'test-policy' }],
      fileSections: [],
    });
  });

  describe('createRequest', () => {
    it('returns 400 when required fields are missing', async () => {
      const result = await commandRequestService.createRequest({}, { username: 'tester3' });

      expect(result.status).toBe(400);
      expect(result.success).toBe(false);
      expect(result.message).toContain('required');
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('returns 400 when asset_id is not numeric', async () => {
      const result = await commandRequestService.createRequest(
        { ...baseCommandRequestBody, asset_id: 'not-a-number' },
        { username: 'tester3' },
      );

      expect(result.status).toBe(400);
      expect(result.message).toContain('numeric Guacamole connection ID');
    });

    it('returns 400 for invalid priority or status', async () => {
      const badPriority = await commandRequestService.createRequest(
        { ...baseCommandRequestBody, priority: 'urgent' },
        { username: 'tester3' },
      );
      expect(badPriority.status).toBe(400);
      expect(badPriority.message).toContain('priority');

      const badStatus = await commandRequestService.createRequest(
        { ...baseCommandRequestBody, status: 'done' },
        { username: 'tester3' },
      );
      expect(badStatus.status).toBe(400);
      expect(badStatus.message).toContain('status');
    });

    it('returns 409 when command is not restricted for the user on the asset', async () => {
      mockIsCommandBlockedForUser.mockResolvedValueOnce({
        blocked: false,
        blockedInDb: false,
        blockedInFile: false,
        dbMatches: [],
        fileSections: [],
      });

      const result = await commandRequestService.createRequest(
        baseCommandRequestBody,
        { username: 'tester3', role: 'user' },
      );

      expect(result.status).toBe(409);
      expect(result.success).toBe(false);
      expect(result.message).toContain('not restricted');
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('inserts a new command request when no canonical row exists', async () => {
      queueQueryResults(mockQuery, [
        { rows: [] },
        { rows: [] },
        { rows: [{ ...pendingCommandRequest, id: 71 }] },
        { rows: [] },
      ]);

      const result = await commandRequestService.createRequest(
        baseCommandRequestBody,
        { username: 'tester3', role: 'user' },
      );

      expect(result.status).toBe(201);
      expect(result.success).toBe(true);
      expect(result.data.id).toBe(71);
      expect(mockConsolidate).toHaveBeenCalledWith({
        username: 'tester3',
        assetId: '224',
        command: 'ls',
        keepRequestId: 71,
      });
      expect(mockQuery).toHaveBeenCalledTimes(4);

      const insertCall = mockQuery.mock.calls[2];
      expect(insertCall[0]).toContain('INSERT INTO asset_requests');
      expect(insertCall[1]).toEqual(
        expect.arrayContaining([
          '224',
          'cyberAsset',
          'Need ls for troubleshooting',
          'tester3',
          'user',
          'Command',
          'ls',
          COMMAND_PLACEHOLDER_DATE,
          COMMAND_PLACEHOLDER_DATE,
          'medium',
          'pending',
        ]),
      );
    });

    it('returns existing approved request without creating a duplicate', async () => {
      queueQueryResults(mockQuery, [{ rows: [approvedCommandRequest] }]);

      const result = await commandRequestService.createRequest(
        baseCommandRequestBody,
        { username: 'tester3' },
      );

      expect(result.status).toBe(200);
      expect(result.message).toContain('already approved');
      expect(result.data.id).toBe(70);
      expect(mockConsolidate).not.toHaveBeenCalled();
      expect(mockQuery).toHaveBeenCalledTimes(1);
    });

    it('re-opens an existing pending/rejected request instead of inserting', async () => {
      const existing = { ...pendingCommandRequest, id: 67, status: 'rejected' };
      queueQueryResults(mockQuery, [
        { rows: [] },
        { rows: [existing] },
        { rows: [{ ...existing, status: 'pending' }] },
        { rows: [] },
      ]);

      const result = await commandRequestService.createRequest(
        baseCommandRequestBody,
        { username: 'tester3' },
      );

      expect(result.status).toBe(200);
      expect(result.message).toBe('Command request updated');
      expect(result.data.status).toBe('pending');
      expect(mockConsolidate).toHaveBeenCalledWith({
        username: 'tester3',
        assetId: '224',
        command: 'ls',
        keepRequestId: 67,
      });

      const updateCall = mockQuery.mock.calls[2];
      expect(updateCall[0]).toContain('UPDATE asset_requests');
      expect(updateCall[1][4]).toBe(67);
    });
  });

  describe('editRequest', () => {
    it('returns 404 for invalid or missing request id', async () => {
      const invalid = await commandRequestService.editRequest('abc', {}, { username: 'admin' });
      expect(invalid.status).toBe(404);

      queueQueryResults(mockQuery, [{ rows: [] }]);
      const missing = await commandRequestService.editRequest('99', {}, { username: 'admin' });
      expect(missing.status).toBe(404);
    });

    it('keeps approved status when only description or comment changes', async () => {
      queueQueryResults(mockQuery, [
        { rows: [approvedCommandRequest] },
        { rows: [approvedCommandRequest] },
        { rows: [approvedCommandRequest] },
        {
          rows: [
            {
              ...approvedCommandRequest,
              description: 'Updated justification',
            },
          ],
        },
        { rows: [] },
      ]);

      const result = await commandRequestService.editRequest(
        '70',
        { description: 'Updated justification' },
        { username: 'admin' },
      );

      expect(result.status).toBe(200);
      expect(result.message).not.toContain('reset to pending');
      expect(result.data.status).toBe('approved');
      expect(mockSyncAcl).not.toHaveBeenCalled();
    });

    it('resets approved request to pending when command or asset changes', async () => {
      queueQueryResults(mockQuery, [
        { rows: [approvedCommandRequest] },
        { rows: [] },
        { rows: [] },
        { rows: [{ ...approvedCommandRequest, status: 'pending', unblock_audit: null }] },
        { rows: [] },
      ]);

      const result = await commandRequestService.editRequest(
        '70',
        { command: 'rm' },
        { username: 'admin' },
      );

      expect(result.status).toBe(200);
      expect(result.message).toContain('reset to pending');
      expect(mockSyncAcl).toHaveBeenCalledTimes(1);
    });

    it('returns already approved when only re-adding the same command on an approved request', async () => {
      queueQueryResults(mockQuery, [{ rows: [approvedCommandRequest] }]);

      const result = await commandRequestService.editRequest(
        '70',
        { command: 'ls ls' },
        { username: 'tester3' },
      );

      expect(result.status).toBe(200);
      expect(result.message).toContain('already approved');
      expect(result.data.status).toBe('approved');
      expect(mockQuery).toHaveBeenCalledTimes(1);
    });

    it('does not reset approved request when command is duplicated in the field', async () => {
      queueQueryResults(mockQuery, [
        { rows: [approvedCommandRequest] },
        { rows: [approvedCommandRequest] },
        {
          rows: [
            {
              ...approvedCommandRequest,
              command: 'ls\nls',
              description: 'Updated justification',
            },
          ],
        },
        { rows: [] },
      ]);

      const result = await commandRequestService.editRequest(
        '70',
        { command: 'ls\nls', description: 'Updated justification' },
        { username: 'admin' },
      );

      expect(result.status).toBe(200);
      expect(result.data.status).toBe('approved');
      expect(mockSyncAcl).not.toHaveBeenCalled();
    });

    it('does not sync ACL when editing a pending request comment only', async () => {
      queueQueryResults(mockQuery, [
        { rows: [pendingCommandRequest] },
        { rows: [{ ...pendingCommandRequest, comment: 'note' }] },
        { rows: [] },
      ]);

      const result = await commandRequestService.editRequest(
        '70',
        { comment: 'note' },
        { username: 'admin' },
      );

      expect(result.status).toBe(200);
      expect(mockSyncAcl).not.toHaveBeenCalled();
    });
  });

  describe('changeRequestStatus', () => {
    it('requires a valid status value', async () => {
      const missing = await commandRequestService.changeRequestStatus('70', {}, { username: 'admin' });
      expect(missing.status).toBe(400);

      const invalid = await commandRequestService.changeRequestStatus(
        '70',
        { status: 'done' },
        { username: 'admin' },
      );
      expect(invalid.status).toBe(400);
    });

    it('returns early when status is unchanged', async () => {
      queueQueryResults(mockQuery, [{ rows: [pendingCommandRequest] }]);

      const result = await commandRequestService.changeRequestStatus(
        '70',
        { status: 'pending' },
        { username: 'admin' },
      );

      expect(result.status).toBe(200);
      expect(result.message).toContain('already pending');
      expect(mockApproveUnblock).not.toHaveBeenCalled();
    });

    it('approves a blocked command, syncs ACL, and consolidates duplicates', async () => {
      mockApproveUnblock.mockResolvedValueOnce({
        ok: true,
        audit: { grantBased: true, command: 'ls', username: 'tester3', assetId: '224' },
      });

      queueQueryResults(mockQuery, [
        { rows: [pendingCommandRequest] },
        { rows: [approvedCommandRequest] },
        { rows: [] },
      ]);

      const result = await commandRequestService.changeRequestStatus(
        '70',
        { status: 'approved', comment: 'Approved by admin' },
        { username: 'admin', role: 'admin' },
      );

      expect(result.status).toBe(200);
      expect(result.success).toBe(true);
      expect(mockApproveUnblock).toHaveBeenCalledWith({
        username: 'tester3',
        assetId: '224',
        command: 'ls',
        requestId: 70,
      });
      expect(mockConsolidate).toHaveBeenCalledWith({
        username: 'tester3',
        assetId: '224',
        command: 'ls',
        keepRequestId: 70,
      });
      expect(mockSyncAcl).toHaveBeenCalledTimes(1);
    });

    it('returns 400 when approveCommandUnblock rejects the request', async () => {
      mockApproveUnblock.mockResolvedValueOnce({
        ok: false,
        status: 400,
        message: 'This command is not blocked for this user on this asset',
      });

      queueQueryResults(mockQuery, [{ rows: [pendingCommandRequest] }]);

      const result = await commandRequestService.changeRequestStatus(
        '70',
        { status: 'approved' },
        { username: 'admin' },
      );

      expect(result.status).toBe(400);
      expect(result.message).toContain('not blocked');
      expect(mockSyncAcl).not.toHaveBeenCalled();
    });

    it('syncs ACL when rejecting a previously approved request', async () => {
      queueQueryResults(mockQuery, [
        { rows: [approvedCommandRequest] },
        { rows: [{ ...approvedCommandRequest, status: 'rejected', unblock_audit: null }] },
        { rows: [] },
      ]);

      const result = await commandRequestService.changeRequestStatus(
        '70',
        { status: 'rejected' },
        { username: 'admin' },
      );

      expect(result.status).toBe(200);
      expect(mockSyncAcl).toHaveBeenCalledTimes(1);
      expect(mockConsolidate).not.toHaveBeenCalled();
    });
  });

  describe('deleteRequest', () => {
    it('syncs ACL after deleting an approved request', async () => {
      queueQueryResults(mockQuery, [
        { rows: [approvedCommandRequest] },
        { rows: [approvedCommandRequest] },
      ]);

      const result = await commandRequestService.deleteRequest('70');

      expect(result.status).toBe(200);
      expect(mockSyncAcl).toHaveBeenCalledTimes(1);
    });

    it('does not sync ACL when deleting a pending request', async () => {
      queueQueryResults(mockQuery, [
        { rows: [pendingCommandRequest] },
        { rows: [pendingCommandRequest] },
      ]);

      const result = await commandRequestService.deleteRequest('70');

      expect(result.status).toBe(200);
      expect(mockSyncAcl).not.toHaveBeenCalled();
    });
  });

  describe('list endpoints', () => {
    it('getMyRequests filters superseded rejected rows', async () => {
      queueQueryResults(mockQuery, [{ rows: [approvedCommandRequest] }]);

      const result = await commandRequestService.getMyRequests('tester3');

      expect(result.status).toBe(200);
      expect(result.data).toHaveLength(1);
      const sql = mockQuery.mock.calls[0][0];
      expect(sql).toContain("ar.status <> 'rejected'");
      expect(sql).toContain('NOT EXISTS');
      expect(mockQuery.mock.calls[0][1]).toEqual(['tester3']);
    });

    it('getAllRequests returns paginated command requests', async () => {
      queueQueryResults(mockQuery, [
        { rows: [{ total: 2 }] },
        { rows: [pendingCommandRequest, approvedCommandRequest] },
      ]);

      const result = await commandRequestService.getAllRequests();

      expect(result.status).toBe(200);
      expect(result.data).toHaveLength(2);
      expect(result.pagination.totalRecords).toBe(2);
      expect(mockQuery.mock.calls[0][0]).toContain("ar.type = 'Command'");
    });

    it('getAllRequests applies status filter in SQL', async () => {
      queueQueryResults(mockQuery, [
        { rows: [{ total: 1 }] },
        { rows: [pendingCommandRequest] },
      ]);

      const result = await commandRequestService.getAllRequests({
        status: 'pending',
        page: 0,
        limit: 10,
      });

      expect(result.status).toBe(200);
      expect(result.data).toHaveLength(1);
      expect(mockQuery.mock.calls[0][0]).toContain('ar.status = $1');
      expect(mockQuery.mock.calls[1][0]).toContain('ar.status = $1');
      expect(mockQuery.mock.calls[0][1]).toEqual(['pending']);
      expect(mockQuery.mock.calls[1][1]).toEqual(['pending', 10, 0]);
    });
  });

  describe('checkCommandRestriction', () => {
    it('returns restricted=true when ACL policy blocks the command', async () => {
      mockIsCommandBlockedForUser.mockResolvedValueOnce({
        blocked: true,
        blockedInDb: true,
        blockedInFile: false,
        dbMatches: [{ policyName: 'block-ls' }],
        fileSections: [],
      });
      queueQueryResults(mockQuery, [{ rows: [] }]);

      const result = await commandRequestService.checkCommandRestriction({
        username: 'tester3',
        asset_id: '224',
        command: 'ls',
      });

      expect(result.status).toBe(200);
      expect(result.data.restricted).toBe(true);
      expect(result.data.matching_policies).toEqual(['block-ls']);
    });

    it('returns restricted=false when no policy applies', async () => {
      mockIsCommandBlockedForUser.mockResolvedValueOnce({
        blocked: false,
        blockedInDb: false,
        blockedInFile: false,
        dbMatches: [],
        fileSections: [],
      });

      const result = await commandRequestService.checkCommandRestriction({
        username: 'tester3',
        asset_id: '224',
        command: 'ls',
      });

      expect(result.status).toBe(409);
      expect(result.data.restricted).toBe(false);
    });
  });
});
