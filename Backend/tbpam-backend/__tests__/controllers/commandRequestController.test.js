import { jest } from '@jest/globals';

const mockCreateRequest = jest.fn();
const mockEditRequest = jest.fn();
const mockChangeRequestStatus = jest.fn();
const mockDeleteRequest = jest.fn();
const mockGetMyRequests = jest.fn();
const mockGetAllRequests = jest.fn();
const mockCheckCommandRestriction = jest.fn();

await jest.unstable_mockModule('../../src/services/commandRequestService.js', () => ({
  commandRequestService: {
    createRequest: mockCreateRequest,
    editRequest: mockEditRequest,
    changeRequestStatus: mockChangeRequestStatus,
    deleteRequest: mockDeleteRequest,
    getMyRequests: mockGetMyRequests,
    getAllRequests: mockGetAllRequests,
    checkCommandRestriction: mockCheckCommandRestriction,
  },
}));

const { commandRequestController } = await import(
  '../../src/controllers/commandRequestController.js'
);

const mockRes = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('commandRequestController', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('POST createRequest forwards body and actor to service', async () => {
    mockCreateRequest.mockResolvedValueOnce({ status: 201, success: true, data: { id: 1 } });
    const req = {
      body: { command: 'ls', asset_id: '224' },
      pam_current_user: { username: 'tester3', attributes: { role: 'user' } },
    };
    const res = mockRes();

    await commandRequestController.createRequest(req, res);

    expect(mockCreateRequest).toHaveBeenCalledWith(req.body, {
      username: 'tester3',
      role: 'user',
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({ status: 201, success: true, data: { id: 1 } });
  });

  it('PATCH changeRequestStatus uses route id and body status', async () => {
    mockChangeRequestStatus.mockResolvedValueOnce({ status: 200, success: true });
    const req = {
      params: { id: '70' },
      body: { status: 'approved', comment: 'ok' },
      pam_current_user: { username: 'admin', attributes: { role: 'admin' } },
    };
    const res = mockRes();

    await commandRequestController.changeRequestStatus(req, res);

    expect(mockChangeRequestStatus).toHaveBeenCalledWith(
      '70',
      { status: 'approved', comment: 'ok' },
      { username: 'admin', role: 'admin' },
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('GET my-command-requests returns 400 without authenticated username', async () => {
    const req = { pam_current_user: {} };
    const res = mockRes();

    await commandRequestController.getMyRequests(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(mockGetMyRequests).not.toHaveBeenCalled();
  });

  it('GET command/all-requests returns service payload', async () => {
    mockGetAllRequests.mockResolvedValueOnce({ status: 200, success: true, data: [] });
    const res = mockRes();

    await commandRequestController.getAllRequests(
      { query: { status: 'pending', search: 'nginx', page: '0', limit: '10' } },
      res,
    );

    expect(mockGetAllRequests).toHaveBeenCalledWith({
      search: 'nginx',
      status: 'pending',
      page: 0,
      limit: 10,
    });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('GET command-requests/restriction/check forwards query params to service', async () => {
    mockCheckCommandRestriction.mockResolvedValueOnce({
      status: 200,
      success: true,
      data: { restricted: true },
    });
    const res = mockRes();

    await commandRequestController.checkCommandRestriction(
      {
        pam_current_user: { username: 'tester3' },
        query: { asset_id: '224', command: 'ls' },
      },
      res,
    );

    expect(mockCheckCommandRestriction).toHaveBeenCalledWith({
      username: 'tester3',
      asset_id: '224',
      command: 'ls',
    });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('returns 500 when service throws', async () => {
    mockDeleteRequest.mockRejectedValueOnce(new Error('db down'));
    const res = mockRes();

    await commandRequestController.deleteRequest({ params: { id: '70' } }, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ success: false, message: 'db down' });
  });
});
