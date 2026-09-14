import { renderHook, act } from '@testing-library/react';
import { useLocalStorage } from '../useLocalStorage';

// Mock localStorage
let store = {};

const localStorageMock = {
  getItem: jest.fn((key) => store[key] || null),
  setItem: jest.fn((key, value) => {
    store[key] = value;
  }),
  removeItem: jest.fn((key) => {
    delete store[key];
  }),
  clear: jest.fn(() => {
    store = {};
  }),
};

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
});

// Mock console.error to avoid noise in tests
const originalConsoleError = console.error;
beforeAll(() => {
  console.error = jest.fn();
});

afterAll(() => {
  console.error = originalConsoleError;
});

describe('useLocalStorage', () => {
  beforeEach(() => {
    // Clear the actual store and reset mocks completely
    store = {};
    jest.clearAllMocks();
    localStorageMock.getItem.mockImplementation((key) => store[key] || null);
  });

  it('returns initial value when localStorage is empty', () => {
    const { result } = renderHook(() => useLocalStorage('initial-test-key', 'initial-value'));

    expect(result.current[0]).toBe('initial-value');
    expect(localStorageMock.getItem).toHaveBeenCalledWith('initial-test-key');
  });

  it('returns stored value from localStorage when available', () => {
    const storedValue = { data: 'stored-data' };
    localStorageMock.getItem.mockReturnValue(JSON.stringify(storedValue));

    const { result } = renderHook(() => useLocalStorage('stored-test-key', 'initial-value'));

    expect(result.current[0]).toEqual(storedValue);
    expect(localStorageMock.getItem).toHaveBeenCalledWith('stored-test-key');
  });

  it('updates stored value and localStorage when setValue is called', () => {
    const { result } = renderHook(() => useLocalStorage('update-test-key', 'initial-value'));

    act(() => {
      result.current[1]('new-value');
    });

    expect(result.current[0]).toBe('new-value');
    expect(localStorageMock.setItem).toHaveBeenCalledWith('update-test-key', JSON.stringify('new-value'));
  });

  it('handles function updates correctly', () => {
    const { result } = renderHook(() => useLocalStorage('function-test-key', 5));

    act(() => {
      result.current[1]((prevValue) => prevValue + 3);
    });

    expect(result.current[0]).toBe(8);
    expect(localStorageMock.setItem).toHaveBeenCalledWith('function-test-key', JSON.stringify(8));
  });

  it('handles complex objects correctly', () => {
    const complexObject = {
      user: {
        id: 1,
        name: 'John Doe',
        preferences: {
          theme: 'dark',
          language: 'en',
        },
      },
      timestamp: Date.now(),
    };

    const { result } = renderHook(() => useLocalStorage('user-data', complexObject));

    act(() => {
      result.current[1](complexObject);
    });

    expect(result.current[0]).toEqual(complexObject);
    expect(localStorageMock.setItem).toHaveBeenCalledWith('user-data', JSON.stringify(complexObject));
  });

  it('handles arrays correctly', () => {
    const arrayData = [1, 2, 3, 'test', { nested: 'value' }];

    const { result } = renderHook(() => useLocalStorage('array-key', arrayData));

    act(() => {
      result.current[1](arrayData);
    });

    expect(result.current[0]).toEqual(arrayData);
    expect(localStorageMock.setItem).toHaveBeenCalledWith('array-key', JSON.stringify(arrayData));
  });

  it('handles null values correctly', () => {
    const { result } = renderHook(() => useLocalStorage('null-key', null));

    act(() => {
      result.current[1](null);
    });

    expect(result.current[0]).toBeNull();
    expect(localStorageMock.setItem).toHaveBeenCalledWith('null-key', JSON.stringify(null));
  });

  it('handles undefined values correctly', () => {
    const { result } = renderHook(() => useLocalStorage('undefined-key', undefined));

    act(() => {
      result.current[1](undefined);
    });

    expect(result.current[0]).toBeUndefined();
    expect(localStorageMock.setItem).toHaveBeenCalledWith('undefined-key', JSON.stringify(undefined));
  });

  it('handles boolean values correctly', () => {
    const { result } = renderHook(() => useLocalStorage('bool-key', false));

    act(() => {
      result.current[1](true);
    });

    expect(result.current[0]).toBe(true);
    expect(localStorageMock.setItem).toHaveBeenCalledWith('bool-key', JSON.stringify(true));
  });

  it('handles number values correctly', () => {
    const { result } = renderHook(() => useLocalStorage('number-key', 0));

    act(() => {
      result.current[1](42.5);
    });

    expect(result.current[0]).toBe(42.5);
    expect(localStorageMock.setItem).toHaveBeenCalledWith('number-key', JSON.stringify(42.5));
  });

  it('handles localStorage getItem errors gracefully', () => {
    localStorageMock.getItem.mockImplementation(() => {
      throw new Error('localStorage error');
    });

    const { result } = renderHook(() => useLocalStorage('error-key', 'fallback-value'));

    expect(result.current[0]).toBe('fallback-value');
    expect(console.error).toHaveBeenCalledWith('Error reading from localStorage:', expect.any(Error));
  });

  it('handles localStorage setItem errors gracefully', () => {
    localStorageMock.setItem.mockImplementation(() => {
      throw new Error('localStorage write error');
    });

    const { result } = renderHook(() => useLocalStorage('error-key', 'initial-value'));

    act(() => {
      result.current[1]('new-value');
    });

    // State should still update even if localStorage fails
    expect(result.current[0]).toBe('new-value');
    expect(console.error).toHaveBeenCalledWith('Error saving to localStorage:', expect.any(Error));
  });

  it('maintains separate state for different keys', () => {
    const { result: result1 } = renderHook(() => useLocalStorage('key1', 'value1'));
    const { result: result2 } = renderHook(() => useLocalStorage('key2', 'value2'));

    act(() => {
      result1.current[1]('new-value1');
      result2.current[1]('new-value2');
    });

    expect(result1.current[0]).toBe('new-value1');
    expect(result2.current[0]).toBe('new-value2');
    expect(localStorageMock.setItem).toHaveBeenCalledWith('key1', JSON.stringify('new-value1'));
    expect(localStorageMock.setItem).toHaveBeenCalledWith('key2', JSON.stringify('new-value2'));
  });

  it('handles JSON parsing errors gracefully', () => {
    // Mock localStorage to return invalid JSON
    localStorageMock.getItem.mockReturnValue('invalid-json');

    const { result } = renderHook(() => useLocalStorage('invalid-key', 'fallback-value'));

    expect(result.current[0]).toBe('fallback-value');
  });

  it('updates localStorage when value changes multiple times', () => {
    const { result } = renderHook(() => useLocalStorage('multi-key', 'initial'));

    act(() => {
      result.current[1]('first-update');
    });

    act(() => {
      result.current[1]('second-update');
    });

    act(() => {
      result.current[1]('third-update');
    });

    expect(result.current[0]).toBe('third-update');
    expect(localStorageMock.setItem).toHaveBeenCalledTimes(3);
    expect(localStorageMock.setItem).toHaveBeenLastCalledWith('multi-key', JSON.stringify('third-update'));
  });
});
