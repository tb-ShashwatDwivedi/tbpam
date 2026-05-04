import { jest } from '@jest/globals';
import { service } from '../../src/services/service.js';

// Mock all external dependencies
jest.mock('../../src/helpers/apiHelperFunction.js', () => ({
  getHelperFunction: jest.fn(),
  postHelperFunction: jest.fn(),
  putHelperFunction: jest.fn(),
  deleteHelperFunction: jest.fn()
}));

jest.mock('../../src/config/db.js', () => ({
  query: jest.fn()
}));

// Import mocked dependencies
import { 
  getHelperFunction, 
  postHelperFunction, 
  putHelperFunction,
  deleteHelperFunction 
} from '../../src/helpers/apiHelperFunction.js';
import { query } from '../../src/config/db.js';

describe('Service - User Management Functions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('users', () => {
    it('should fetch users with default pagination', async () => {
      // Arrange
      const token = 'test-token';
      const mockResponse = {
        status: 200,
        data: [
          { id: 1, username: 'user1', email: 'user1@test.com' },
          { id: 2, username: 'user2', email: 'user2@test.com' }
        ]
      };

      getHelperFunction.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await service.users({ token });

      // Assert
      expect(getHelperFunction).toHaveBeenCalledWith({
        url: expect.stringContaining('page=0'),
        token: token
      });
      expect(result).toEqual(mockResponse);
    });

    it('should fetch users with custom pagination and search', async () => {
      // Arrange
      const token = 'test-token';
      const page = 1;
      const limit = 20;
      const search = 'john';
      const mockResponse = {
        status: 200,
        data: [{ id: 1, username: 'john', email: 'john@test.com' }]
      };

      getHelperFunction.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await service.users({ token, page, limit, search });

      // Assert
      expect(getHelperFunction).toHaveBeenCalledWith({
        url: expect.stringContaining('page=1'),
        token: token
      });
      expect(getHelperFunction).toHaveBeenCalledWith({
        url: expect.stringContaining('limit=20'),
        token: token
      });
      expect(result).toEqual(mockResponse);
    });

    it('should handle empty user list response', async () => {
      // Arrange
      const token = 'test-token';
      const mockResponse = {
        status: 200,
        data: []
      };

      getHelperFunction.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await service.users({ token });

      // Assert
      expect(result).toEqual(mockResponse);
      expect(result.data).toHaveLength(0);
    });
  });

  describe('createUser', () => {
    it('should create a new user successfully', async () => {
      // Arrange
      const userData = {
        username: 'newuser',
        email: 'newuser@test.com',
        password: 'securepass123',
        role: 'user'
      };
      const token = 'test-token';
      const currentUser = 'admin';

      const mockResponse = {
        status: 201,
        data: { id: 3, username: 'newuser', email: 'newuser@test.com' }
      };

      // Mock database insert for audit log
      query.mockResolvedValueOnce({ rows: [] });
      postHelperFunction.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await service.createUser(userData, token, currentUser);

      // Assert
      expect(postHelperFunction).toHaveBeenCalledWith({
        url: expect.any(String),
        data: expect.objectContaining({
          username: 'newuser',
          email: 'newuser@test.com'
        }),
        token: token
      });
      expect(result).toEqual(mockResponse);
    });

    it('should handle user creation validation errors', async () => {
      // Arrange
      const invalidUserData = {
        username: '', // Invalid empty username
        email: 'invalid-email', // Invalid email format
      };
      const token = 'test-token';
      const currentUser = 'admin';

      const mockErrorResponse = {
        status: 400,
        message: 'Validation failed',
        errors: ['Username is required', 'Invalid email format']
      };

      postHelperFunction.mockResolvedValueOnce(mockErrorResponse);

      // Act
      const result = await service.createUser(invalidUserData, token, currentUser);

      // Assert
      expect(result).toEqual(mockErrorResponse);
      expect(result.status).toBe(400);
    });

    it('should handle duplicate username error', async () => {
      // Arrange
      const userData = {
        username: 'existinguser',
        email: 'new@test.com',
        password: 'securepass123'
      };
      const token = 'test-token';
      const currentUser = 'admin';

      const mockErrorResponse = {
        status: 409,
        message: 'Username already exists'
      };

      postHelperFunction.mockResolvedValueOnce(mockErrorResponse);

      // Act
      const result = await service.createUser(userData, token, currentUser);

      // Assert
      expect(result).toEqual(mockErrorResponse);
      expect(result.status).toBe(409);
    });
  });

  describe('getUser', () => {
    it('should fetch user by ID successfully', async () => {
      // Arrange
      const userId = 1;
      const token = 'test-token';
      const mockResponse = {
        status: 200,
        data: {
          id: 1,
          username: 'testuser',
          email: 'testuser@test.com',
          role: 'user',
          createdAt: '2024-01-01T00:00:00Z'
        }
      };

      getHelperFunction.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await service.getUser(userId, token);

      // Assert
      expect(getHelperFunction).toHaveBeenCalledWith({
        url: expect.stringContaining(`/${userId}`),
        token: token
      });
      expect(result).toEqual(mockResponse);
    });

    it('should handle user not found error', async () => {
      // Arrange
      const userId = 999;
      const token = 'test-token';
      const mockErrorResponse = {
        status: 404,
        message: 'User not found'
      };

      getHelperFunction.mockResolvedValueOnce(mockErrorResponse);

      // Act
      const result = await service.getUser(userId, token);

      // Assert
      expect(result).toEqual(mockErrorResponse);
      expect(result.status).toBe(404);
    });
  });

  describe('updateUser', () => {
    it('should update user successfully', async () => {
      // Arrange
      const userId = 1;
      const updateData = {
        email: 'updated@test.com',
        role: 'admin'
      };
      const token = 'test-token';
      const currentUser = 'admin';

      const mockResponse = {
        status: 200,
        data: {
          id: 1,
          username: 'testuser',
          email: 'updated@test.com',
          role: 'admin'
        }
      };

      putHelperFunction.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await service.updateUser(userId, updateData, token, currentUser);

      // Assert
      expect(putHelperFunction).toHaveBeenCalledWith({
        url: expect.stringContaining(`/${userId}`),
        data: updateData,
        token: token
      });
      expect(result).toEqual(mockResponse);
    });

    it('should handle unauthorized update attempt', async () => {
      // Arrange
      const userId = 1;
      const updateData = { role: 'admin' };
      const token = 'invalid-token';
      const currentUser = 'user';

      const mockErrorResponse = {
        status: 403,
        message: 'Insufficient permissions'
      };

      putHelperFunction.mockResolvedValueOnce(mockErrorResponse);

      // Act
      const result = await service.updateUser(userId, updateData, token, currentUser);

      // Assert
      expect(result).toEqual(mockErrorResponse);
      expect(result.status).toBe(403);
    });
  });

  describe('deleteUser', () => {
    it('should delete user successfully', async () => {
      // Arrange
      const userId = 1;
      const token = 'test-token';
      const currentUser = 'admin';

      const mockResponse = {
        status: 200,
        message: 'User deleted successfully'
      };

      deleteHelperFunction.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await service.deleteUser(userId, token, currentUser);

      // Assert
      expect(deleteHelperFunction).toHaveBeenCalledWith({
        url: expect.stringContaining(`/${userId}`),
        token: token
      });
      expect(result).toEqual(mockResponse);
    });

    it('should prevent self-deletion', async () => {
      // Arrange
      const userId = 1;
      const token = 'test-token';
      const currentUser = 'admin';

      const mockErrorResponse = {
        status: 400,
        message: 'Cannot delete yourself'
      };

      deleteHelperFunction.mockResolvedValueOnce(mockErrorResponse);

      // Act
      const result = await service.deleteUser(userId, token, currentUser);

      // Assert
      expect(result).toEqual(mockErrorResponse);
    });

    it('should handle delete user not found', async () => {
      // Arrange
      const userId = 999;
      const token = 'test-token';
      const currentUser = 'admin';

      const mockErrorResponse = {
        status: 404,
        message: 'User not found'
      };

      deleteHelperFunction.mockResolvedValueOnce(mockErrorResponse);

      // Act
      const result = await service.deleteUser(userId, token, currentUser);

      // Assert
      expect(result).toEqual(mockErrorResponse);
      expect(result.status).toBe(404);
    });
  });
});

describe('Service - User Data Validation', () => {
  describe('Input sanitization', () => {
    it('should handle special characters in user data', async () => {
      // Arrange
      const userData = {
        username: 'user<script>alert("xss")</script>',
        email: 'test@domain.com',
        firstName: 'John\'s Name',
        lastName: 'O\'Connor'
      };
      const token = 'test-token';
      const currentUser = 'admin';

      postHelperFunction.mockResolvedValueOnce({
        status: 201,
        data: { id: 1, username: userData.username }
      });

      // Act
      const result = await service.createUser(userData, token, currentUser);

      // Assert
      expect(postHelperFunction).toHaveBeenCalledWith({
        url: expect.any(String),
        data: expect.objectContaining({
          username: userData.username
        }),
        token: token
      });
      expect(result.status).toBe(201);
    });
  });
});