# Unit Testing Guide - AAA Pattern Implementation

## Overview

This project follows the **AAA (Arrange-Act-Assert) Pattern** for unit testing, which provides a clear and consistent structure for all test cases.

## AAA Pattern Explanation

### 🔧 **Arrange**
Set up the test data, mock dependencies, and prepare the environment for testing.
```javascript
// Arrange
const token = 'test-auth-token';
const userData = { username: 'testuser', email: 'test@example.com' };
mockService.mockResolvedValueOnce({ status: 200 });
```

### ⚡ **Act**
Execute the function or method being tested with the arranged data.
```javascript
// Act
const result = await service.createUser(userData, token);
```

### ✅ **Assert**
Verify that the expected outcome occurred using assertions.
```javascript
// Assert
expect(result.status).toBe(200);
expect(mockService).toHaveBeenCalledWith(userData, token);
```

## Test Structure

### File Organization
```
__tests__/
├── setup.js                    # Global test configuration
├── services/
│   ├── service.test.js          # Authentication & core functions
│   ├── service.users.test.js    # User management functions
│   └── service.utils.test.js    # Utility functions
└── README.md                    # This file
```

### Test Categories

#### 1. **Authentication Tests** (`service.test.js`)
- ✅ `getAuthToken` - IP validation, threat detection, breach notifications
- ✅ `logout` - Session cleanup and logging
- ✅ `getDashboardKpi` - Dashboard data aggregation

#### 2. **User Management Tests** (`service.users.test.js`)
- ✅ `users` - User listing with pagination and search
- ✅ `createUser` - User creation with validation
- ✅ `getUser` - Individual user retrieval
- ✅ `updateUser` - User modification
- ✅ `deleteUser` - User removal with constraints

#### 3. **Utility Function Tests** (`service.utils.test.js`)
- ✅ Time handling (IST offset, epoch conversion)
- ✅ Array normalization
- ✅ IP address validation
- ✅ String cleaning (terminal control characters)
- ✅ Command parsing from logs
- ✅ Pagination calculations

## Mock Strategy

### External Dependencies Mocked:
- `apiHelperFunction.js` - HTTP API calls
- `db.js` - Database queries
- `notificationService.js` - Notification system
- `netDataHelperFunction.js` - Network data operations

### Mock Example Following AAA:
```javascript
describe('createUser', () => {
  it('should create a new user successfully', async () => {
    // Arrange
    const userData = { username: 'newuser', email: 'test@example.com' };
    const token = 'valid-token';
    const expectedResponse = { status: 201, data: { id: 1, ...userData } };
    
    postHelperFunction.mockResolvedValueOnce(expectedResponse);
    
    // Act
    const result = await service.createUser(userData, token, 'admin');
    
    // Assert
    expect(result).toEqual(expectedResponse);
    expect(postHelperFunction).toHaveBeenCalledWith({
      url: expect.any(String),
      data: expect.objectContaining(userData),
      token: token
    });
  });
});
```

## Test Data Patterns

### Using Test Helpers:
```javascript
// Arrange using global helpers
const mockUser = testHelpers.generateUser({ username: 'testuser' });
const mockResponse = testHelpers.createMockDbResult([mockUser]);
const mockRequest = testHelpers.createMockRequest({ body: userData });
```

### Error Scenario Testing:
```javascript
it('should handle network timeout errors', async () => {
  // Arrange
  const networkError = new Error('Network timeout');
  networkError.code = 'ECONNABORTED';
  getHelperFunction.mockRejectedValueOnce(networkError);
  
  // Act & Assert
  await expect(service.getDashboardKpi(token)).rejects.toThrow('Network timeout');
});
```

## Coverage Goals

### Function Coverage: ✅
- Authentication functions: 100%
- User CRUD operations: 100%
- Error handling paths: 100%
- Utility functions: 90%+

### Branch Coverage: ✅
- Success paths: ✅
- Error conditions: ✅  
- Edge cases: ✅
- Input validation: ✅

## Best Practices Implemented

### ✅ **Clear Test Names**
```javascript
it('should return 403 error when source_ip is missing')
it('should block malicious IP and return 404 error') 
it('should trigger breach notification on failed login')
```

### ✅ **Independent Tests**
- Each test can run in isolation
- No shared state between tests
- Clean setup/teardown

### ✅ **Meaningful Assertions**
```javascript
// Good - specific expectations
expect(result.status).toBe(403);
expect(result.message).toBe('Please allow all the permissions');

// Good - verify interactions
expect(mockFunction).toHaveBeenCalledWith(expectedArgs);
expect(mockFunction).toHaveBeenCalledTimes(1);
```

### ✅ **Error Testing**
- Network failures
- Invalid inputs
- Unauthorized access
- Missing resources
- Database errors

## Running the Tests

See the main project README for execution commands and CI/CD integration.

---

## Team Confirmation Checklist ✅

**Following AAA Pattern?** 
- ✅ All tests clearly separated into Arrange-Act-Assert sections
- ✅ Comments mark each section for clarity
- ✅ Consistent structure across all test files

**Test Quality Standards:**
- ✅ Descriptive test names explaining the scenario
- ✅ Independent tests with proper setup/cleanup  
- ✅ Comprehensive mocking of external dependencies
- ✅ Error scenarios and edge cases covered
- ✅ Meaningful assertions with specific expectations

**Everyone please confirm you're following this approach! 🚀**
# Unit Testing Guide - AAA Pattern Implementation

## Overview

This project follows the **AAA (Arrange-Act-Assert) Pattern** for unit testing, which provides a clear and consistent structure for all test cases.

## AAA Pattern Explanation

### 🔧 **Arrange**
Set up the test data, mock dependencies, and prepare the environment for testing.
```javascript
// Arrange
const token = 'test-auth-token';
const userData = { username: 'testuser', email: 'test@example.com' };
mockService.mockResolvedValueOnce({ status: 200 });
```

### ⚡ **Act**
Execute the function or method being tested with the arranged data.
```javascript
// Act
const result = await service.createUser(userData, token);
```

### ✅ **Assert**
Verify that the expected outcome occurred using assertions.
```javascript
// Assert
expect(result.status).toBe(200);
expect(mockService).toHaveBeenCalledWith(userData, token);
```

## Test Structure

### File Organization
```
__tests__/
├── setup.js                    # Global test configuration
├── services/
│   ├── service.test.js          # Authentication & core functions
│   ├── service.users.test.js    # User management functions
│   └── service.utils.test.js    # Utility functions
└── README.md                    # This file
```

### Test Categories

#### 1. **Authentication Tests** (`service.test.js`)
- ✅ `getAuthToken` - IP validation, threat detection, breach notifications
- ✅ `logout` - Session cleanup and logging
- ✅ `getDashboardKpi` - Dashboard data aggregation

#### 2. **User Management Tests** (`service.users.test.js`)
- ✅ `users` - User listing with pagination and search
- ✅ `createUser` - User creation with validation
- ✅ `getUser` - Individual user retrieval
- ✅ `updateUser` - User modification
- ✅ `deleteUser` - User removal with constraints

#### 3. **Utility Function Tests** (`service.utils.test.js`)
- ✅ Time handling (IST offset, epoch conversion)
- ✅ Array normalization
- ✅ IP address validation
- ✅ String cleaning (terminal control characters)
- ✅ Command parsing from logs
- ✅ Pagination calculations

## Mock Strategy

### External Dependencies Mocked:
- `apiHelperFunction.js` - HTTP API calls
- `db.js` - Database queries
- `notificationService.js` - Notification system
- `netDataHelperFunction.js` - Network data operations

### Mock Example Following AAA:
```javascript
describe('createUser', () => {
  it('should create a new user successfully', async () => {
    // Arrange
    const userData = { username: 'newuser', email: 'test@example.com' };
    const token = 'valid-token';
    const expectedResponse = { status: 201, data: { id: 1, ...userData } };
    
    postHelperFunction.mockResolvedValueOnce(expectedResponse);
    
    // Act
    const result = await service.createUser(userData, token, 'admin');
    
    // Assert
    expect(result).toEqual(expectedResponse);
    expect(postHelperFunction).toHaveBeenCalledWith({
      url: expect.any(String),
      data: expect.objectContaining(userData),
      token: token
    });
  });
});
```

## Test Data Patterns

### Using Test Helpers:
```javascript
// Arrange using global helpers
const mockUser = testHelpers.generateUser({ username: 'testuser' });
const mockResponse = testHelpers.createMockDbResult([mockUser]);
const mockRequest = testHelpers.createMockRequest({ body: userData });
```

### Error Scenario Testing:
```javascript
it('should handle network timeout errors', async () => {
  // Arrange
  const networkError = new Error('Network timeout');
  networkError.code = 'ECONNABORTED';
  getHelperFunction.mockRejectedValueOnce(networkError);
  
  // Act & Assert
  await expect(service.getDashboardKpi(token)).rejects.toThrow('Network timeout');
});
```

## Coverage Goals

### Function Coverage: ✅
- Authentication functions: 100%
- User CRUD operations: 100%
- Error handling paths: 100%
- Utility functions: 90%+

### Branch Coverage: ✅
- Success paths: ✅
- Error conditions: ✅  
- Edge cases: ✅
- Input validation: ✅

## Best Practices Implemented

### ✅ **Clear Test Names**
```javascript
it('should return 403 error when source_ip is missing')
it('should block malicious IP and return 404 error') 
it('should trigger breach notification on failed login')
```

### ✅ **Independent Tests**
- Each test can run in isolation
- No shared state between tests
- Clean setup/teardown

### ✅ **Meaningful Assertions**
```javascript
// Good - specific expectations
expect(result.status).toBe(403);
expect(result.message).toBe('Please allow all the permissions');

// Good - verify interactions
expect(mockFunction).toHaveBeenCalledWith(expectedArgs);
expect(mockFunction).toHaveBeenCalledTimes(1);
```

### ✅ **Error Testing**
- Network failures
- Invalid inputs
- Unauthorized access
- Missing resources
- Database errors

## Running the Tests

See the main project README for execution commands and CI/CD integration.

---

## Team Confirmation Checklist ✅

**Following AAA Pattern?** 
- ✅ All tests clearly separated into Arrange-Act-Assert sections
- ✅ Comments mark each section for clarity
- ✅ Consistent structure across all test files

**Test Quality Standards:**
- ✅ Descriptive test names explaining the scenario
- ✅ Independent tests with proper setup/cleanup  
- ✅ Comprehensive mocking of external dependencies
- ✅ Error scenarios and edge cases covered
- ✅ Meaningful assertions with specific expectations

**Everyone please confirm you're following this approach! 🚀**
