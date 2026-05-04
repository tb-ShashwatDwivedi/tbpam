// Basic test to verify Jest setup works
describe('Basic Test Setup', () => {
  it('should run basic assertions', () => {
    // Arrange
    const testValue = 42;
    const testString = 'Hello World';
    
    // Act
    const result = testValue * 2;
    const upperString = testString.toUpperCase();
    
    // Assert
    expect(result).toBe(84);
    expect(upperString).toBe('HELLO WORLD');
  });

  it('should handle async operations', async () => {
    // Arrange
    const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    
    // Act
    const start = Date.now();
    await delay(10);
    const end = Date.now();
    
    // Assert
    expect(end - start).toBeGreaterThanOrEqual(10);
  });

  it('should work with arrays and objects', () => {
    // Arrange
    const testArray = [1, 2, 3];
    const testObject = { name: 'test', value: 100 };
    
    // Act
    const doubled = testArray.map(x => x * 2);
    const updatedObject = { ...testObject, value: testObject.value + 50 };
    
    // Assert
    expect(doubled).toEqual([2, 4, 6]);
    expect(updatedObject).toEqual({ name: 'test', value: 150 });
  });
});