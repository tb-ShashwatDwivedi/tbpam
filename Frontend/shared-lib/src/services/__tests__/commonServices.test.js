import { 
  range, 
  segmentColorCode, 
  getInterfaceDataChatLabel, 
  getInterfaceDataChatYAxisLabel,
  CapitalizeFirstLetter,
  removeHTMLTags,
  convertCsvContent,
  generateRandomAlphanumericPart,
  generateUniqueRandomString,
  convertToUppercase,
  checkPrivilege,
  validatePassword,
  generateCaptcha,
  getImageExtension
} from '../commonServices';

describe('commonServices - Pure Functions', () => {
  describe('range', () => {
    it('generates range from start to end (exclusive)', () => {
      expect(range(0, 5)).toEqual([0, 1, 2, 3, 4]);
      expect(range(1, 4)).toEqual([1, 2, 3]);
      expect(range(-2, 3)).toEqual([-2, -1, 0, 1, 2]);
    });

    it('returns empty array when start >= end', () => {
      expect(range(5, 5)).toEqual([]);
      expect(range(10, 5)).toEqual([]);
    });

    it('handles negative ranges', () => {
      expect(range(-5, -1)).toEqual([-5, -4, -3, -2]);
      expect(range(-3, 2)).toEqual([-3, -2, -1, 0, 1]);
    });
  });

  describe('segmentColorCode', () => {
    it('returns green for values <= 30', () => {
      expect(segmentColorCode([25])).toBe('varGreen');
      expect(segmentColorCode([0])).toBe('varGreen');
      expect(segmentColorCode([30])).toBe('varGreen');
    });

    it('returns orange for values between 30 and 60', () => {
      expect(segmentColorCode([35])).toBe('varOrange');
      expect(segmentColorCode([45])).toBe('varOrange');
      expect(segmentColorCode([59])).toBe('varOrange');
    });

    it('returns red for values >= 60', () => {
      expect(segmentColorCode([60])).toBe('varRed');
      expect(segmentColorCode([75])).toBe('varRed');
      expect(segmentColorCode([100])).toBe('varRed');
    });

    it('handles array with 3 values correctly', () => {
      const result = segmentColorCode([0, 20, 100]);
      expect(result).toEqual(['varGreen', 'varGrey']);
      
      const result2 = segmentColorCode([0, 50, 100]);
      expect(result2).toEqual(['varOrange', 'varGrey']);
      
      const result3 = segmentColorCode([0, 80, 100]);
      expect(result3).toEqual(['varRed', 'varGrey']);
    });

    it('handles edge cases for 3-value arrays', () => {
      const result = segmentColorCode([0, 30, 100]);
      expect(result).toEqual(['varGreen', 'varGrey']);
      
      const result2 = segmentColorCode([0, 60, 100]);
      expect(result2).toEqual(['varRed', 'varGrey']);
    });

    it('handles negative values', () => {
      expect(segmentColorCode([-10])).toBe('varGreen');
      expect(segmentColorCode([-50])).toBe('varGreen');
    });

    it('handles decimal values', () => {
      expect(segmentColorCode([29.9])).toBe('varGreen');
      expect(segmentColorCode([30.1])).toBe('varOrange');
      expect(segmentColorCode([59.9])).toBe('varOrange');
      expect(segmentColorCode([60.1])).toBe('varRed');
    });
  });

  describe('getInterfaceDataChatLabel', () => {
    it('returns correct labels for Bandwidth InOut', () => {
      const result = getInterfaceDataChatLabel('Bandwidth InOut');
      expect(result).toEqual(['kilobits_in', 'kilobits_out']);
    });

    it('returns correct labels for Discards Percentage', () => {
      const result = getInterfaceDataChatLabel('Discards Percentage');
      expect(result).toEqual(['packets_in', 'packets_out']);
    });

    it('returns correct labels for Errors Percentage InOut', () => {
      const result = getInterfaceDataChatLabel('Errors Percentage InOut');
      expect(result).toEqual(['packets_in', 'packets_out']);
    });

    it('returns undefined for unknown values', () => {
      const result = getInterfaceDataChatLabel('Unknown Metric');
      expect(result).toBeUndefined();
    });

    it('handles case sensitivity', () => {
      const result = getInterfaceDataChatLabel('bandwidth inout');
      expect(result).toBeUndefined();
    });
  });

  describe('getInterfaceDataChatYAxisLabel', () => {
    it('returns correct Y-axis label for Bandwidth InOut', () => {
      const result = getInterfaceDataChatYAxisLabel('Bandwidth InOut');
      expect(result).toBe('kilobit/sec');
    });

    it('returns correct Y-axis label for Discards Percentage', () => {
      const result = getInterfaceDataChatYAxisLabel('Discards Percentage');
      expect(result).toBe('packet/sec');
    });

    it('returns correct Y-axis label for Errors Percentage InOut', () => {
      const result = getInterfaceDataChatYAxisLabel('Errors Percentage InOut');
      expect(result).toBe('packet/sec');
    });

    it('returns undefined for unknown values', () => {
      const result = getInterfaceDataChatYAxisLabel('Unknown Metric');
      expect(result).toBeUndefined();
    });

    it('handles case sensitivity', () => {
      const result = getInterfaceDataChatYAxisLabel('bandwidth inout');
      expect(result).toBeUndefined();
    });
  });

  describe('CapitalizeFirstLetter', () => {
    it('capitalizes first letter of string', () => {
      expect(CapitalizeFirstLetter('hello')).toBe('Hello');
      expect(CapitalizeFirstLetter('world')).toBe('World');
      expect(CapitalizeFirstLetter('test')).toBe('Test');
    });

    it('handles null and undefined', () => {
      expect(CapitalizeFirstLetter(null)).toBe(null);
      expect(CapitalizeFirstLetter(undefined)).toBe(undefined);
    });

    it('handles empty string', () => {
      expect(CapitalizeFirstLetter('')).toBe('');
    });

    it('handles single character', () => {
      expect(CapitalizeFirstLetter('a')).toBe('A');
    });
  });

  describe('removeHTMLTags', () => {
    it('removes HTML tags from string', () => {
      expect(removeHTMLTags('<p>Hello <strong>World</strong></p>')).toBe('Hello World');
      expect(removeHTMLTags('<div>Test <span>content</span></div>')).toBe('Test content');
    });

    it('handles null and undefined', () => {
      expect(removeHTMLTags(null)).toBe(false);
      expect(removeHTMLTags(undefined)).toBe(false);
    });

    it('handles empty string', () => {
      expect(removeHTMLTags('')).toBe(false);
    });

    it('handles string without HTML tags', () => {
      expect(removeHTMLTags('Plain text')).toBe('Plain text');
    });

    it('handles complex HTML', () => {
      const html = '<html><body><h1>Title</h1><p>Paragraph with <a href="#">link</a></p></body></html>';
      expect(removeHTMLTags(html)).toBe('Title Paragraph with link');
    });
  });

  describe('convertCsvContent', () => {
    it('converts HTML content to CSV format', () => {
      const html = '<p>Hello <strong>World</strong></p>';
      const result = convertCsvContent(html);
      expect(result).toBe('"Hello World"');
    });

    it('removes extra whitespace and line breaks', () => {
      const html = '<p>  Multiple   \n\n  spaces  </p>';
      const result = convertCsvContent(html);
      expect(result).toBe('"Multiple spaces"');
    });

    it('handles complex HTML structure', () => {
      const html = '<div><h1>Title</h1><p>Content with <a href="#">link</a></p></div>';
      const result = convertCsvContent(html);
      expect(result).toBe('"Title Content with link"');
    });
  });

  describe('generateRandomAlphanumericPart', () => {
    it('generates string of correct length', () => {
      const result1 = generateRandomAlphanumericPart(5);
      const result2 = generateRandomAlphanumericPart(10);
      
      expect(result1).toHaveLength(5);
      expect(result2).toHaveLength(10);
    });

    it('generates alphanumeric characters', () => {
      const result = generateRandomAlphanumericPart(20);
      expect(result).toMatch(/^[A-Za-z0-9]+$/);
    });

    it('generates different strings on multiple calls', () => {
      const result1 = generateRandomAlphanumericPart(8);
      const result2 = generateRandomAlphanumericPart(8);
      expect(result1).not.toBe(result2);
    });
  });

  describe('generateUniqueRandomString', () => {
    it('generates string with correct format', () => {
      const result = generateUniqueRandomString();
      expect(result).toMatch(/^[A-Za-z0-9]{8}-[A-Za-z0-9]{4}-[A-Za-z0-9]{6}-[A-Za-z0-9]{4}$/);
    });

    it('generates different strings on multiple calls', () => {
      const result1 = generateUniqueRandomString();
      const result2 = generateUniqueRandomString();
      expect(result1).not.toBe(result2);
    });

    it('has correct total length', () => {
      const result = generateUniqueRandomString();
      // 8 + 4 + 6 + 4 + 3 hyphens = 25 characters
      expect(result).toHaveLength(25);
    });
  });

  describe('convertToUppercase', () => {
    it('converts string to uppercase', () => {
      expect(convertToUppercase('hello')).toBe('HELLO');
      expect(convertToUppercase('world')).toBe('WORLD');
      expect(convertToUppercase('Test123')).toBe('TEST123');
    });

    it('handles already uppercase string', () => {
      expect(convertToUppercase('HELLO')).toBe('HELLO');
    });

    it('handles mixed case', () => {
      expect(convertToUppercase('HeLLo WoRLd')).toBe('HELLO WORLD');
    });
  });

  describe('checkPrivilege', () => {
    it('returns true when user has privilege', () => {
      const privileges = ['admin', 'user', 'editor'];
      expect(checkPrivilege('admin', privileges)).toBe(true);
      expect(checkPrivilege('user', privileges)).toBe(true);
    });

    it('returns false when user does not have privilege', () => {
      const privileges = ['admin', 'user'];
      expect(checkPrivilege('superuser', privileges)).toBe(false);
    });

    it('returns false when privileges array is empty', () => {
      expect(checkPrivilege('admin', [])).toBe(false);
    });

    it('returns false when privileges is undefined', () => {
      expect(checkPrivilege('admin', undefined)).toBe(false);
    });

    it('returns false when privileges is null', () => {
      expect(checkPrivilege('admin', null)).toBe(false);
    });
  });

  describe('validatePassword', () => {
    it('returns true for valid password', () => {
      expect(validatePassword('StrongPass123!')).toBe(true);
      expect(validatePassword('MyP@ssw0rd')).toBe(true);
    });

    it('returns error message for weak passwords', () => {
      expect(validatePassword('password')).toBe('Weak password detected. Please choose a stronger password.');
      expect(validatePassword('123456')).toBe('Weak password detected. Please choose a stronger password.');
      expect(validatePassword('admin')).toBe('Weak password detected. Please choose a stronger password.');
    });

    it('returns error message for admin variations', () => {
      expect(validatePassword('admin@123456789')).toBe('Weak password detected. Please choose a stronger password.');
      expect(validatePassword('test@123456789')).toBe('Weak password detected. Please choose a stronger password.');
    });

    it('returns error message for passwords that do not meet pattern requirements', () => {
      expect(validatePassword('weak')).toBe('Password must meet requirements');
      expect(validatePassword('onlylowercase')).toBe('Password must meet requirements');
    });
  });

  describe('generateCaptcha', () => {
    it('generates addition captcha', () => {
      const result = generateCaptcha();
      expect(result).toHaveProperty('question');
      expect(result).toHaveProperty('answer');
      expect(typeof result.question).toBe('string');
      expect(typeof result.answer).toBe('string');
    });

    it('generates valid addition question', () => {
      const result = generateCaptcha();
      if (result.question.includes('+')) {
        const [num1, num2] = result.question.split(' + ').map(Number);
        expect(num1).toBeGreaterThan(0);
        expect(num1).toBeLessThanOrEqual(20);
        expect(num2).toBeGreaterThan(0);
        expect(num2).toBeLessThanOrEqual(20);
        expect(Number(result.answer)).toBe(num1 + num2);
      }
    });

    it('generates valid subtraction question', () => {
      const result = generateCaptcha();
      if (result.question.includes('-')) {
        const [num1, num2] = result.question.split(' - ').map(Number);
        expect(num1).toBeGreaterThanOrEqual(10);
        expect(num1).toBeLessThanOrEqual(30);
        expect(num2).toBeGreaterThan(0);
        expect(num2).toBeLessThan(num1);
        expect(Number(result.answer)).toBe(num1 - num2);
      }
    });

    it('generates different questions on multiple calls', () => {
      const result1 = generateCaptcha();
      const result2 = generateCaptcha();
      expect(result1.question).not.toBe(result2.question);
    });
  });

  describe('getImageExtension', () => {
    it('detects PNG extension', () => {
      const pngData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
      expect(getImageExtension(pngData)).toBe('png');
    });

    it('detects JPEG extension', () => {
      const jpegData = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=';
      expect(getImageExtension(jpegData)).toBe('jpeg');
    });

    it('returns empty string for unknown format', () => {
      const unknownData = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      expect(getImageExtension(unknownData)).toBe('');
    });

    it('handles empty string', () => {
      expect(getImageExtension('')).toBe('');
    });
  });
});
