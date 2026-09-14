import React from 'react';
import { render } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';

// Custom render function that includes providers
const AllTheProviders = ({ children }) => {
  return (
    <BrowserRouter>
      {children}
    </BrowserRouter>
  );
};

const customRender = (ui, options = {}) =>
  render(ui, { wrapper: AllTheProviders, ...options });

// Mock data generators
export const createMockUser = (overrides = {}) => ({
  id: 1,
  username: 'testuser',
  email: 'test@example.com',
  role: 'user',
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
  ...overrides
});

export const createMockTableData = (count = 5) => {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `Item ${index + 1}`,
    status: index % 2 === 0 ? 'active' : 'inactive',
    createdAt: new Date(2024, 0, index + 1).toISOString(),
    updatedAt: new Date(2024, 0, index + 1).toISOString()
  }));
};

export const createMockPaginationData = (overrides = {}) => ({
  currentPage: 1,
  totalPages: 10,
  totalItems: 100,
  itemsPerPage: 10,
  hasNextPage: true,
  hasPrevPage: false,
  ...overrides
});

// Mock API responses
export const createMockApiResponse = (data, overrides = {}) => ({
  data,
  status: 200,
  statusText: 'OK',
  headers: {},
  config: {},
  ...overrides
});

export const createMockApiError = (status = 500, message = 'Internal Server Error') => ({
  response: {
    data: { message },
    status,
    statusText: 'Error'
  },
  message,
  isAxiosError: true
});

// Event helpers
export const fireEventAsync = async (element, eventType, options = {}) => {
  return new Promise((resolve) => {
    const event = new Event(eventType, { bubbles: true, ...options });
    element.dispatchEvent(event);
    setTimeout(resolve, 0);
  });
};

// Wait helpers
export const waitForElementToBeRemoved = (element) => {
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (!document.contains(element)) {
        observer.disconnect();
        resolve();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
};

// Mock window methods
export const mockWindowMethods = () => {
  const originalScrollTo = window.scrollTo;
  const originalResizeTo = window.resizeTo;
  
  beforeAll(() => {
    window.scrollTo = jest.fn();
    window.resizeTo = jest.fn();
  });
  
  afterAll(() => {
    window.scrollTo = originalScrollTo;
    window.resizeTo = originalResizeTo;
  });
};

// Mock IntersectionObserver
export const mockIntersectionObserver = () => {
  const mockIntersectionObserver = jest.fn();
  mockIntersectionObserver.mockReturnValue({
    observe: () => null,
    unobserve: () => null,
    disconnect: () => null,
  });
  window.IntersectionObserver = mockIntersectionObserver;
};

// Mock ResizeObserver
export const mockResizeObserver = () => {
  const mockResizeObserver = jest.fn();
  mockResizeObserver.mockReturnValue({
    observe: () => null,
    unobserve: () => null,
    disconnect: () => null,
  });
  window.ResizeObserver = mockResizeObserver;
};

// Mock matchMedia
export const mockMatchMedia = (matches = false) => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation(query => ({
      matches,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
};

// Test data constants
export const TEST_STRINGS = {
  SHORT: 'Test',
  MEDIUM: 'This is a medium length test string',
  LONG: 'This is a very long test string that exceeds normal length limits and should be handled appropriately by the component or function being tested',
  SPECIAL_CHARS: 'Test@#$%^&*()_+-=[]{}|;:,.<>?',
  UNICODE: 'Test with unicode: 🚀🎉🌟',
  NUMBERS: '12345',
  EMPTY: '',
  WHITESPACE: '   ',
  NEWLINES: 'Line 1\nLine 2\nLine 3'
};

export const TEST_NUMBERS = {
  ZERO: 0,
  POSITIVE: 42,
  NEGATIVE: -42,
  DECIMAL: 3.14,
  LARGE: 999999999,
  SMALL: 0.000001,
  INFINITY: Infinity,
  NEGATIVE_INFINITY: -Infinity,
  NAN: NaN
};

export const TEST_BOOLEANS = {
  TRUE: true,
  FALSE: false
};

export const TEST_ARRAYS = {
  EMPTY: [],
  NUMBERS: [1, 2, 3, 4, 5],
  STRINGS: ['a', 'b', 'c'],
  MIXED: [1, 'string', true, null, undefined],
  NESTED: [[1, 2], [3, 4], [5, 6]],
  OBJECTS: [{ id: 1 }, { id: 2 }, { id: 3 }]
};

export const TEST_OBJECTS = {
  EMPTY: {},
  SIMPLE: { key: 'value' },
  NESTED: { 
    level1: { 
      level2: { 
        level3: 'deep value' 
      } 
    } 
  },
  ARRAY_PROP: { items: [1, 2, 3] },
  FUNCTION_PROP: { 
    handler: jest.fn(),
    asyncHandler: jest.fn().mockResolvedValue('result')
  }
};

// Re-export everything from @testing-library/react
export * from '@testing-library/react';

// Override render with our custom one
export { customRender as render };
