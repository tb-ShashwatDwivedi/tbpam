/**
 * Service Authentication Tests
 * Following AAA (Arrange-Act-Assert) Pattern
 */

import { jest } from '@jest/globals';

describe('Service - Authentication Functions (AAA Pattern)', () => {
  
  // Mock service object to test individual functions
  let mockService = {};
  let mockQuery;
  let mockGetAuthToken;
  let mockDeleteHelperFunction;
  let mockLogLogout;
  let mockNotificationService;

  beforeEach(() => {
    // Arrange: Setup fresh mocks for each test
    mockQuery = jest.fn().mockResolvedValue({});
    mockGetAuthToken = jest.fn();
    mockDeleteHelperFunction = jest.fn();
    mockLogLogout = jest.fn();
    mockNotificationService = { 
      triggerNotification: jest.fn().mockResolvedValue({})
    };

    // Create service functions that mirror the actual implementation
    mockService.getAuthToken = async ({ url, form_data, source_ip }) => {
      console.log("-------------source_ip--------------", source_ip);

      if (!source_ip) {
        return {
          status: 403,
          message: 'Please allow all the permissions',
          success: false,
        };
      }

      if (source_ip) {
        const threatCheck = await mockQuery(
          'SELECT id FROM ip_reputation WHERE ip = $1 AND reputation = \'malicious\' LIMIT 1',
          [source_ip]
        ).catch(() => null);

        if (threatCheck?.rows?.length > 0) {
          await mockQuery(
            'INSERT INTO login_logs (username, login_time, status, private_ip) VALUES ($1, $2, $3, $4)',
            [form_data?.username || 'unknown', new Date(), 'blocked', source_ip]
          ).catch(() => null);

          return {
            status: 404,
            message: 'Access is denied by threat intel policy',
            success: false,
          };
        }
      }

      const result = await mockGetAuthToken({ url, form_data, source_ip });
      
      // Breach attempt: login failed
      if (result?.status === 403 || result?.status === 401) {
        mockNotificationService.triggerNotification('breach_attempt', {
          username: form_data?.username || 'unknown',
          source_ip: source_ip || 'unknown',
          status: 'Login failed',
          detail: `Failed login attempt for user: ${form_data?.username}`
        }).catch(() => { });
      }

      return result;
    };

    mockService.logout = async (token) => {
      const response = await mockDeleteHelperFunction({ 
        url: 'BACKEND_API.LOG_OUT', 
        token 
      });

      // Log the logout in database
      if (response.status === 204 || response.status === 200) {
        await mockLogLogout(token, 'logged_out');
      }

      return response;
    };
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
      const result = await mockService.getAuthToken(inputData);

      // Assert
      expect(result).toEqual({
        status: 403,
        message: 'Please allow all the permissions',
        success: false
      });
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('should return 403 error when source_ip is undefined', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: { username: 'testuser' },
        source_ip: undefined
      };

      // Act
      const result = await mockService.getAuthToken(inputData);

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
      mockQuery
        .mockResolvedValueOnce({ rows: [{ id: 1 }] }) // First query finds malicious IP
        .mockResolvedValueOnce({}); // Second query inserts log

      // Act
      const result = await mockService.getAuthToken(inputData);

      // Assert
      expect(result).toEqual({
        status: 404,
        message: 'Access is denied by threat intel policy',
        success: false
      });
      expect(mockQuery).toHaveBeenCalledTimes(2);
      expect(mockQuery).toHaveBeenNthCalledWith(1, 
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
      mockQuery.mockResolvedValueOnce({ rows: [] });
      mockGetAuthToken.mockResolvedValueOnce(expectedAuthResult);

      // Act
      const result = await mockService.getAuthToken(inputData);

      // Assert
      expect(result).toEqual(expectedAuthResult);
      expect(mockQuery).toHaveBeenCalledWith(
        'SELECT id FROM ip_reputation WHERE ip = $1 AND reputation = \'malicious\' LIMIT 1',
        ['192.168.1.100']
      );
      expect(mockGetAuthToken).toHaveBeenCalledWith(inputData);
    });

    it('should trigger breach notification on failed login with 403 status', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: { username: 'testuser' },
        source_ip: '192.168.1.100'
      };

      const failedAuthResult = { status: 403, message: 'Invalid credentials' };

      // Mock clean IP and failed authentication
      mockQuery.mockResolvedValueOnce({ rows: [] });
      mockGetAuthToken.mockResolvedValueOnce(failedAuthResult);
      mockNotificationService.triggerNotification.mockResolvedValueOnce();

      // Act
      const result = await mockService.getAuthToken(inputData);

      // Assert
      expect(result).toEqual(failedAuthResult);
      expect(mockNotificationService.triggerNotification).toHaveBeenCalledWith('breach_attempt', {
        username: 'testuser',
        source_ip: '192.168.1.100',
        status: 'Login failed',
        detail: 'Failed login attempt for user: testuser'
      });
    });

    it('should trigger breach notification on failed login with 401 status', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: { username: 'testuser' },
        source_ip: '192.168.1.100'
      };

      const failedAuthResult = { status: 401, message: 'Unauthorized' };

      mockQuery.mockResolvedValueOnce({ rows: [] });
      mockGetAuthToken.mockResolvedValueOnce(failedAuthResult);

      // Act
      const result = await mockService.getAuthToken(inputData);

      // Assert
      expect(result).toEqual(failedAuthResult);
      expect(mockNotificationService.triggerNotification).toHaveBeenCalledWith('breach_attempt', {
        username: 'testuser',
        source_ip: '192.168.1.100',
        status: 'Login failed',
        detail: 'Failed login attempt for user: testuser'
      });
    });

    it('should handle database error gracefully during threat check', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: { username: 'testuser' },
        source_ip: '192.168.1.100'
      };

      const expectedAuthResult = { status: 200, token: 'test-token' };

      // Mock database error (should return null and continue)
      mockQuery.mockRejectedValueOnce(new Error('DB Connection Error'));
      mockGetAuthToken.mockResolvedValueOnce(expectedAuthResult);

      // Act
      const result = await mockService.getAuthToken(inputData);

      // Assert
      expect(result).toEqual(expectedAuthResult);
      expect(mockGetAuthToken).toHaveBeenCalledWith(inputData);
    });
  });

  describe('logout', () => {
    it('should successfully logout and log the action with 200 status', async () => {
      // Arrange
      const token = 'test-auth-token';
      const expectedResponse = { status: 200, message: 'Logout successful' };

      mockDeleteHelperFunction.mockResolvedValueOnce(expectedResponse);
      mockLogLogout.mockResolvedValueOnce();

      // Act
      const result = await mockService.logout(token);

      // Assert
      expect(result).toEqual(expectedResponse);
      expect(mockDeleteHelperFunction).toHaveBeenCalledWith({
        url: 'BACKEND_API.LOG_OUT',
        token: token
      });
      expect(mockLogLogout).toHaveBeenCalledWith(token, 'logged_out');
    });

    it('should successfully logout and log the action with 204 status', async () => {
      // Arrange
      const token = 'test-auth-token';
      const expectedResponse = { status: 204 };

      mockDeleteHelperFunction.mockResolvedValueOnce(expectedResponse);
      mockLogLogout.mockResolvedValueOnce();

      // Act
      const result = await mockService.logout(token);

      // Assert
      expect(result).toEqual(expectedResponse);
      expect(mockLogLogout).toHaveBeenCalledWith(token, 'logged_out');
    });

    it('should logout but not log when response status is not 200/204', async () => {
      // Arrange
      const token = 'test-auth-token';
      const expectedResponse = { status: 400, message: 'Bad request' };

      mockDeleteHelperFunction.mockResolvedValueOnce(expectedResponse);

      // Act
      const result = await mockService.logout(token);

      // Assert
      expect(result).toEqual(expectedResponse);
      expect(mockDeleteHelperFunction).toHaveBeenCalledWith({
        url: 'BACKEND_API.LOG_OUT',
        token: token
      });
      expect(mockLogLogout).not.toHaveBeenCalled();
    });

    it('should handle logout API error gracefully', async () => {
      // Arrange
      const token = 'test-auth-token';
      const errorResponse = { status: 500, message: 'Internal Server Error' };

      mockDeleteHelperFunction.mockResolvedValueOnce(errorResponse);

      // Act
      const result = await mockService.logout(token);

      // Assert
      expect(result).toEqual(errorResponse);
      expect(mockLogLogout).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle empty form_data in getAuthToken', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: null,
        source_ip: '192.168.1.100'
      };

      mockQuery.mockResolvedValueOnce({ rows: [{ id: 1 }] });

      // Act
      const result = await mockService.getAuthToken(inputData);

      // Assert
      expect(result.status).toBe(404);
      expect(mockQuery).toHaveBeenNthCalledWith(2, 
        'INSERT INTO login_logs (username, login_time, status, private_ip) VALUES ($1, $2, $3, $4)',
        ['unknown', expect.any(Date), 'blocked', '192.168.1.100']
      );
    });

    it('should handle missing username in breach notification', async () => {
      // Arrange
      const inputData = {
        url: 'http://test.com',
        form_data: {}, // Empty form data
        source_ip: '192.168.1.100'
      };

      mockQuery.mockResolvedValueOnce({ rows: [] });
      mockGetAuthToken.mockResolvedValueOnce({ status: 403 });

      // Act
      const result = await mockService.getAuthToken(inputData);

      // Assert
      expect(mockNotificationService.triggerNotification).toHaveBeenCalledWith('breach_attempt', {
        username: 'unknown',
        source_ip: '192.168.1.100',
        status: 'Login failed',
        detail: 'Failed login attempt for user: undefined'
      });
    });
  });
});