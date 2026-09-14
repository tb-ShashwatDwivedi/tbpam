# Testing Guide for Shared Library

This document provides comprehensive guidance for writing and running tests in the shared library project.

## Table of Contents

- [Overview](#overview)
- [Test Structure](#test-structure)
- [Running Tests](#running-tests)
- [Writing Tests](#writing-tests)
- [Test Utilities](#test-utilities)
- [Best Practices](#best-practices)
- [Common Patterns](#common-patterns)
- [Troubleshooting](#troubleshooting)

## Overview

The shared library uses Jest as the test runner and React Testing Library for component testing. We aim for comprehensive test coverage with a focus on user behavior and component integration.

## Test Structure

```
src/
├── __tests__/           # Test utilities and shared test files
│   └── test-utils.js    # Common test helpers and custom render
├── components/
│   └── Common/
│       ├── __tests__/   # Component test files
│       │   ├── LoadingSpinner.test.jsx
│       │   ├── FormInput.test.jsx
│       │   └── StatusBadge.test.jsx
│       ├── LoadingSpinner.jsx
│       ├── FormInput.jsx
│       └── StatusBadge.jsx
├── hooks/
│   └── __tests__/
│       └── useLocalStorage.test.js
├── services/
│   └── __tests__/
│       └── commonServices.test.js
└── helper/
    └── __tests__/
        └── roleHelper.test.js
```

## Running Tests

### Basic Commands

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run tests with HTML coverage report
npm run test:coverage:open

# Run tests for CI
npm run test:ci

# Debug tests
npm run test:debug

# Update snapshots
npm run test:update
```

### Running Specific Tests

```bash
# Run tests for a specific file
npm test -- LoadingSpinner.test.jsx

# Run tests matching a pattern
npm test -- --testNamePattern="renders with"

# Run tests in a specific directory
npm test -- components/Common
```

## Writing Tests

### Component Testing

#### Basic Component Test

```jsx
import React from 'react';
import { render, screen } from '@testing-library/react';
import MyComponent from '../MyComponent';

describe('MyComponent', () => {
  const defaultProps = {
    title: 'Test Title',
    onClick: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders with default props', () => {
    render(<MyComponent {...defaultProps} />);
    
    expect(screen.getByText('Test Title')).toBeInTheDocument();
  });

  it('calls onClick when button is clicked', () => {
    render(<MyComponent {...defaultProps} />);
    
    const button = screen.getByRole('button');
    fireEvent.click(button);
    
    expect(defaultProps.onClick).toHaveBeenCalledTimes(1);
  });
});
```

#### Testing Component Variants

```jsx
describe('Component variants', () => {
  it('renders different variants correctly', () => {
    const variants = ['primary', 'secondary', 'danger'];
    
    variants.forEach(variant => {
      const { container } = render(<MyComponent variant={variant} />);
      const element = container.querySelector('.component');
      
      expect(element).toHaveClass(`variant-${variant}`);
    });
  });
});
```

#### Testing Async Behavior

```jsx
it('shows loading state while fetching data', async () => {
  render(<MyComponent />);
  
  expect(screen.getByText('Loading...')).toBeInTheDocument();
  
  await waitFor(() => {
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });
  
  expect(screen.getByText('Data loaded')).toBeInTheDocument();
});
```

### Hook Testing

```jsx
import { renderHook, act } from '@testing-library/react';
import { useLocalStorage } from '../useLocalStorage';

describe('useLocalStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns initial value when localStorage is empty', () => {
    const { result } = renderHook(() => useLocalStorage('key', 'initial'));
    
    expect(result.current[0]).toBe('initial');
  });

  it('updates value and localStorage', () => {
    const { result } = renderHook(() => useLocalStorage('key', 'initial'));
    
    act(() => {
      result.current[1]('new-value');
    });
    
    expect(result.current[0]).toBe('new-value');
    expect(localStorage.getItem('key')).toBe('"new-value"');
  });
});
```

### Service/Utility Testing

```jsx
import { formatDate, validateEmail } from '../utils';

describe('formatDate', () => {
  it('formats date correctly', () => {
    const date = new Date('2024-01-15');
    const result = formatDate(date);
    
    expect(result).toBe('15/01/2024');
  });

  it('handles invalid date gracefully', () => {
    const result = formatDate('invalid-date');
    
    expect(result).toBe('Invalid Date');
  });
});
```

## Test Utilities

### Custom Render Function

```jsx
import { render } from '../__tests__/test-utils';

// This automatically includes Router and other providers
render(<MyComponent />);
```

### Mock Data Generators

```jsx
import { 
  createMockUser, 
  createMockTableData,
  createMockApiResponse 
} from '../__tests__/test-utils';

const user = createMockUser({ role: 'admin' });
const tableData = createMockTableData(10);
const apiResponse = createMockApiResponse(user);
```

### Mock Functions

```jsx
import { TEST_OBJECTS } from '../__tests__/test-utils';

const mockHandler = TEST_OBJECTS.FUNCTION_PROP.handler;
const mockAsyncHandler = TEST_OBJECTS.FUNCTION_PROP.asyncHandler;
```

## Best Practices

### 1. Test Organization

- Group related tests using `describe` blocks
- Use descriptive test names that explain the expected behavior
- Test one thing per test case
- Use `beforeEach` and `afterEach` for setup and cleanup

### 2. Component Testing

- Test user interactions, not implementation details
- Use semantic queries (getByRole, getByLabelText) when possible
- Test accessibility features
- Test error states and edge cases

### 3. Mocking

- Mock external dependencies (APIs, localStorage, etc.)
- Use `jest.fn()` for function mocks
- Mock browser APIs that aren't available in test environment
- Keep mocks simple and focused

### 4. Assertions

- Use specific assertions that test the actual behavior
- Test both positive and negative cases
- Verify side effects (API calls, state changes, etc.)
- Use custom matchers when appropriate

### 5. Test Data

- Use realistic test data
- Test edge cases (empty strings, null values, etc.)
- Use constants for repeated test data
- Generate dynamic test data when appropriate

## Common Patterns

### Testing Form Components

```jsx
it('submits form with correct data', () => {
  const onSubmit = jest.fn();
  render(<MyForm onSubmit={onSubmit} />);
  
  const nameInput = screen.getByLabelText('Name');
  const emailInput = screen.getByLabelText('Email');
  const submitButton = screen.getByRole('button', { name: 'Submit' });
  
  fireEvent.change(nameInput, { target: { value: 'John Doe' } });
  fireEvent.change(emailInput, { target: { value: 'john@example.com' } });
  fireEvent.click(submitButton);
  
  expect(onSubmit).toHaveBeenCalledWith({
    name: 'John Doe',
    email: 'john@example.com'
  });
});
```

### Testing Conditional Rendering

```jsx
it('shows loading state when loading is true', () => {
  const { rerender } = render(<MyComponent loading={true} />);
  
  expect(screen.getByText('Loading...')).toBeInTheDocument();
  
  rerender(<MyComponent loading={false} />);
  
  expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
});
```

### Testing Error Boundaries

```jsx
it('shows error message when component throws', () => {
  const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  
  render(<ErrorBoundary><ThrowingComponent /></ErrorBoundary>);
  
  expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  
  consoleSpy.mockRestore();
});
```

## Troubleshooting

### Common Issues

#### 1. Test Environment Issues

```bash
# If you get "document is not defined" errors
# Make sure jest.config.js has:
testEnvironment: "jsdom"
```

#### 2. Import/Module Issues

```bash
# If you get module resolution errors
# Check that the import path is correct
# Ensure the file exists and exports the component/function
```

#### 3. Async Test Issues

```bash
# If async tests are flaky
# Use waitFor instead of setTimeout
# Ensure proper cleanup in afterEach
```

#### 4. Mock Issues

```bash
# If mocks aren't working
# Check that jest.mock() is called before imports
# Ensure mocks are properly restored
```

### Debugging Tests

```bash
# Run tests with verbose output
npm test -- --verbose

# Run a single test file
npm test -- --testNamePattern="specific test name"

# Use console.log in tests (will show in test output)
console.log('Debug info:', someVariable);
```

### Performance Tips

- Use `--maxWorkers=1` for debugging
- Use `--runInBand` for sequential execution
- Use `--detectOpenHandles` to find hanging promises
- Use `--forceExit` as a last resort

## Coverage Goals

We aim for:
- **Lines**: 70% minimum
- **Functions**: 70% minimum  
- **Branches**: 70% minimum
- **Statements**: 70% minimum

Run `npm run test:coverage` to check current coverage levels.

## Contributing

When adding new tests:
1. Follow the existing patterns and structure
2. Ensure tests are comprehensive and meaningful
3. Update this documentation if adding new testing patterns
4. Run the full test suite before submitting changes

## Resources

- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/)
- [Testing Best Practices](https://kentcdodds.com/blog/common-mistakes-with-react-testing-library)
- [Jest Cheat Sheet](https://github.com/sapegin/jest-cheat-sheet)
