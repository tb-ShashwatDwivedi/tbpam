import { jest } from '@jest/globals';
import { service } from '../../src/services/service.js';

// Mock all external dependencies
jest.mock('../../src/helpers/apiHelperFunction.js', () => ({
  getHelperFunction: jest.fn(),
  postHelperFunction: jest.fn(),
  putHelperFunction: jest.fn(),
  deleteHelperFunction: jest.fn(),
  pathcHelperFunction: jest.fn(),
  vaultPostHelperFunction: jest.fn(),
  vaultGetHelperFunction: jest.fn(),
  vaultPutHelperFunction: jest.fn(),
  vaultDeleteHelperFunction: jest.fn(),
  vaultPostJsonHelperFunction: jest.fn(),
  getAuthToken: jest.fn(),
  logLogout: jest.fn()
}));

jest.mock('../../src/config/db.js', () => ({
  query: jest.fn()
}));

jest.mock('../../src/services/notificationService.js', () => ({
  notificationService: {
    triggerNotification: jest.fn(),
    sendEmail: jest.fn(),
  }
}));

jest.mock('../../src/helpers/netDataHelperFunction.js', () => ({
  getNetDataHelperFunction: jest.fn()
}));

// Import mocked dependencies
import { 
  getHelperFunction, 
  deleteHelperFunction, 
  getAuthToken, 
  logLogout 
} from '../../src/helpers/apiHelperFunction.js';
import { query } from '../../src/config/db.js';
import { notificationService } from '../../src/services/notificationService.js';

describe('Service - Authentication Functions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getAuthToken', () => {
    it('should return 403 error when source_ip is missing', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: { username: 'testuser' },
        source_ip: null
      };

      // Act
      const result = await service.getAuthToken(inputData);

      // Assert
      expect(result).toEqual({
        status: 403,
        message: 'Please allow all the permissions',
        success: false
      });
    });

    it('should block malicious IP and return 404 error', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: { username: 'testuser' },
        source_ip: '192.168.1.100'
      };

      // Mock threat check to return malicious IP
      query
        .mockResolvedValueOnce({ rows: [{ id: 1 }] }) // First query finds malicious IP
        .mockResolvedValueOnce({}); // Second query inserts log

      // Act
      const result = await service.getAuthToken(inputData);

      // Assert
      expect(result).toEqual({
        status: 404,
        message: 'Access is denied by threat intel policy',
        success: false
      });
      expect(query).toHaveBeenCalledTimes(2);
      expect(query).toHaveBeenNthCalledWith(1, 
        'SELECT id FROM ip_reputation WHERE ip = $1 AND reputation = \'malicious\' LIMIT 1',
        ['192.168.1.100']
      );
    });

    it('should process authentication successfully for clean IP', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: { username: 'testuser' },
        source_ip: '192.168.1.100'
      };

      const expectedAuthResult = { status: 200, token: 'test-token' };

      // Mock threat check to return no results (clean IP)
      query.mockResolvedValueOnce({ rows: [] });
      getAuthToken.mockResolvedValueOnce(expectedAuthResult);

      // Act
      const result = await service.getAuthToken(inputData);

      // Assert
      expect(result).toEqual(expectedAuthResult);
      expect(query).toHaveBeenCalledWith(
        'SELECT id FROM ip_reputation WHERE ip = $1 AND reputation = \'malicious\' LIMIT 1',
        ['192.168.1.100']
      );
      expect(getAuthToken).toHaveBeenCalledWith(inputData);
    });

    it('should trigger breach notification on failed login', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: { username: 'testuser' },
        source_ip: '192.168.1.100'
      };

      const failedAuthResult = { status: 403, message: 'Invalid credentials' };

      // Mock clean IP and failed authentication
      query.mockResolvedValueOnce({ rows: [] });
      getAuthToken.mockResolvedValueOnce(failedAuthResult);
      notificationService.triggerNotification.mockResolvedValueOnce();

      // Act
      const result = await service.getAuthToken(inputData);

      // Assert
      expect(result).toEqual(failedAuthResult);
      expect(notificationService.triggerNotification).toHaveBeenCalledWith('breach_attempt', {
        username: 'testuser',
        source_ip: '192.168.1.100',
        status: 'Login failed',
        detail: 'Failed login attempt for user: testuser'
      });
    });
  });

  describe('logout', () => {
    it('should successfully logout and log the action', async () => {
      // Arrange
      const token = 'test-auth-token';
      const expectedResponse = { status: 200, message: 'Logout successful' };

      deleteHelperFunction.mockResolvedValueOnce(expectedResponse);
      logLogout.mockResolvedValueOnce();

      // Act
      const result = await service.logout(token);

      // Assert
      expect(result).toEqual(expectedResponse);
      expect(deleteHelperFunction).toHaveBeenCalledWith({
        url: expect.any(String), // BACKEND_API.LOG_OUT
        token: token
      });
      expect(logLogout).toHaveBeenCalledWith(token, 'logged_out');
    });

    it('should logout but not log when response status is not 200/204', async () => {
      // Arrange
      const token = 'test-auth-token';
      const expectedResponse = { status: 400, message: 'Bad request' };

      deleteHelperFunction.mockResolvedValueOnce(expectedResponse);

      // Act
      const result = await service.logout(token);

      // Assert
      expect(result).toEqual(expectedResponse);
      expect(deleteHelperFunction).toHaveBeenCalledWith({
        url: expect.any(String),
        token: token
      });
      expect(logLogout).not.toHaveBeenCalled();
    });

    it('should handle logout with 204 status code', async () => {
      // Arrange
      const token = 'test-auth-token';
      const expectedResponse = { status: 204 };

      deleteHelperFunction.mockResolvedValueOnce(expectedResponse);
      logLogout.mockResolvedValueOnce();

      // Act
      const result = await service.logout(token);

      // Assert
      expect(result).toEqual(expectedResponse);
      expect(logLogout).toHaveBeenCalledWith(token, 'logged_out');
    });
  });

  describe('getDashboardKpi', () => {
    it('should return dashboard KPI data successfully', async () => {
      // Arrange
      const token = 'test-auth-token';
      const mockUsersData = {
        status: 200,
        data: [{ id: 1, username: 'user1' }, { id: 2, username: 'user2' }]
      };
      const mockConnectionsData = {
        status: 200,
        data: [{ id: 1, name: 'conn1' }, { id: 2, name: 'conn2' }]
      };

      getHelperFunction
        .mockResolvedValueOnce(mockUsersData)
        .mockResolvedValueOnce(mockConnectionsData);

      // Act
      const result = await service.getDashboardKpi(token);

      // Assert
      expect(getHelperFunction).toHaveBeenCalledTimes(2);
      expect(getHelperFunction).toHaveBeenNthCalledWith(1, {
        url: expect.any(String), // BACKEND_API.GET_USERS
        token: token
      });
      expect(getHelperFunction).toHaveBeenNthCalledWith(2, {
        url: expect.any(String), // BACKEND_API.CONNECTIONS
        token: token
      });
      expect(result).toBeDefined();
    });

    it('should handle API errors gracefully', async () => {
      // Arrange
      const token = 'test-auth-token';
      const errorResponse = { status: 500, message: 'Internal server error' };

      getHelperFunction.mockRejectedValueOnce(new Error('API Error'));

      // Act & Assert
      await expect(service.getDashboardKpi(token)).rejects.toThrow('API Error');
    });
  });
});

describe('Service - Utility Functions', () => {
  describe('Helper function integration', () => {
    it('should handle pagination parameters correctly', async () => {
      // Arrange
      const token = 'test-token';
      const page = 2;
      const limit = 5;
      const search = 'test-search';

      const mockResponse = {
        status: 200,
        data: [],
        total: 0
      };

      getHelperFunction.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await service.users({ token, page, limit, search });

      // Assert
      expect(getHelperFunction).toHaveBeenCalledWith({
        url: expect.stringContaining('page=2'),
        token: token
      });
    });
  });
});

describe('Service - Report Scheduling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should accept emailDistribution alias when creating report schedule', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ column_name: 'login_time' }] })
      .mockResolvedValueOnce({ rows: [{ id: 100 }] });

    const result = await service.createReportSchedule({
      name: 'Audit Report - Daily',
      type: 'audit',
      frequency: 'daily',
      run_time: '08:30',
      emailDistribution: ['ops@example.com'],
      table: 'login_logs',
      dateRange: 'last_7_days',
      created_by: 'tester',
    });

    expect(result.status).toBe(201);
    expect(result.success).toBe(true);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO report_schedules'),
      expect.arrayContaining([expect.stringContaining('["ops@example.com"]')]),
      { isWrite: true }
    );
  });

  it('should not clear recipients when update payload omits recipients', async () => {
    query
      .mockResolvedValueOnce({
        rows: [{
          id: 7,
          frequency: 'Daily',
          run_time: '08:00',
          day_of_week: null,
          day_of_month: null,
          data_source: 'login_logs',
          date_range: 'last_30_days',
          recipients: ['ops@example.com'],
        }],
      })
      .mockResolvedValueOnce({ rows: [{ column_name: 'login_time' }] })
      .mockResolvedValueOnce({ rows: [{ id: 7 }] });

    const result = await service.updateReportSchedule(7, {
      run_time: '09:00',
      table: 'login_logs',
      dateRange: 'last_30_days',
    });

    expect(result.status).toBe(200);
    expect(result.success).toBe(true);
    const updateCall = query.mock.calls[2];
    expect(updateCall[0]).toContain('UPDATE report_schedules');
    expect(updateCall[1][7]).toBeNull();
    expect(updateCall[2]).toEqual({ isWrite: true });
  });
});

describe('Service - Error Handling', () => {
  describe('Network error scenarios', () => {
    it('should handle network timeout errors', async () => {
      // Arrange
      const token = 'test-token';
      const networkError = new Error('Network timeout');
      networkError.code = 'ECONNABORTED';

      getHelperFunction.mockRejectedValueOnce(networkError);

      // Act & Assert
      await expect(service.getDashboardKpi(token)).rejects.toThrow('Network timeout');
    });

    it('should handle unauthorized access errors', async () => {
      // Arrange
      const token = 'invalid-token';
      const unauthorizedResponse = { status: 401, message: 'Unauthorized' };

      getHelperFunction.mockResolvedValueOnce(unauthorizedResponse);

      // Act
      const result = await service.getDashboardKpi(token);

      // Assert
      expect(result).toBeDefined();
      // The function should return the response even if unauthorized
    });
  });
});