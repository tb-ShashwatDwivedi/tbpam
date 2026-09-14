import { findOptionsToAssignRole } from '../roleHelper';

// Mock console.log to avoid noise in tests
const originalConsoleLog = console.log;
beforeAll(() => {
  console.log = jest.fn();
});

afterAll(() => {
  console.log = originalConsoleLog;
});

describe('roleHelper', () => {
  beforeEach(() => {
    console.log.mockClear();
  });

  describe('findOptionsToAssignRole', () => {
    it('returns base roles when no configuration is provided', () => {
      const result = findOptionsToAssignRole({});
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" }
      ]);
    });

    it('adds NAC roles when NAC is enabled in configuration', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: "1" }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "NAC User", value: "nacUser" },
        { label: "NAC Admin", value: "nacadmin" }
      ]);
    });

    it('adds Syslog roles when logs are enabled in configuration', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { logs: "1" }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "Syslog Admin", value: "syslogAdmin" },
        { label: "Syslog User", value: "syslogUser" }
      ]);
    });

    it('adds IAM roles when IAM is enabled in configuration', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { iam: "1" }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "IAM Admin", value: "iamAdmin" },
        { label: "IAM User", value: "iamUser" }
      ]);
    });

    it('adds multiple role types when multiple services are enabled', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: "1", logs: "1", iam: "1" }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "NAC User", value: "nacUser" },
        { label: "NAC Admin", value: "nacadmin" },
        { label: "Syslog Admin", value: "syslogAdmin" },
        { label: "Syslog User", value: "syslogUser" },
        { label: "IAM Admin", value: "iamAdmin" },
        { label: "IAM User", value: "iamUser" }
      ]);
    });

    it('handles configuration with multiple items', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: "1" },
          { logs: "1" },
          { iam: "1" }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "NAC User", value: "nacUser" },
        { label: "NAC Admin", value: "nacadmin" },
        { label: "Syslog Admin", value: "syslogAdmin" },
        { label: "Syslog User", value: "syslogUser" },
        { label: "IAM Admin", value: "iamAdmin" },
        { label: "IAM User", value: "iamUser" }
      ]);
    });

    it('handles configuration with mixed enabled/disabled services', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: "1", logs: "0", iam: "1" }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "NAC User", value: "nacUser" },
        { label: "NAC Admin", value: "nacadmin" },
        { label: "IAM Admin", value: "iamAdmin" },
        { label: "IAM User", value: "iamUser" }
      ]);
    });

    it('handles configuration with string values other than "1"', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: "enabled", logs: "true", iam: "yes" }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" }
      ]);
    });

    it('handles configuration with numeric values', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: 1, logs: 0, iam: 1 }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "NAC User", value: "nacUser" },
        { label: "NAC Admin", value: "nacadmin" },
        { label: "IAM Admin", value: "iamAdmin" },
        { label: "IAM User", value: "iamUser" }
      ]);
    });

    it('handles configuration with boolean values', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: true, logs: false, iam: true }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "NAC User", value: "nacUser" },
        { label: "NAC Admin", value: "nacadmin" },
        { label: "IAM Admin", value: "iamAdmin" },
        { label: "IAM User", value: "iamUser" }
      ]);
    });

    it('handles empty configuration array', () => {
      const configuration = {
        Configuration: JSON.stringify([])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" }
      ]);
    });

    it('handles configuration with undefined values', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: undefined, logs: undefined, iam: undefined }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" }
      ]);
    });

    it('handles configuration with null values', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { nac: null, logs: null, iam: null }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" }
      ]);
    });

    it('handles malformed configuration gracefully', () => {
      const configuration = {
        Configuration: 'invalid-json'
      };
      
      expect(() => {
        findOptionsToAssignRole(configuration);
      }).toThrow();
    });

    it('handles configuration with missing Configuration property', () => {
      const configuration = {};
      
      const result = findOptionsToAssignRole(configuration);
      expect(result).toEqual([
        { label: "Admin", value: "admin" }
      ]);
    });

    it('handles configuration with nested objects', () => {
      const configuration = {
        Configuration: JSON.stringify([
          { 
            nac: "1", 
            logs: "1", 
            iam: "1",
            nested: {
              service: "1"
            }
          }
        ])
      };
      
      const result = findOptionsToAssignRole(configuration);
      
      expect(result).toEqual([
        { label: "Admin", value: "admin" },
        { label: "NAC User", value: "nacUser" },
        { label: "NAC Admin", value: "nacadmin" },
        { label: "Syslog Admin", value: "syslogAdmin" },
        { label: "Syslog User", value: "syslogUser" },
        { label: "IAM Admin", value: "iamAdmin" },
        { label: "IAM User", value: "iamUser" }
      ]);
    });

    it('logs configuration data for debugging', () => {
      const configuration = {
        Configuration: JSON.stringify([{ nac: "1" }])
      };
      
      findOptionsToAssignRole(configuration);
      
      expect(console.log).toHaveBeenCalledWith('configurations : ', configuration, 'object');
      expect(console.log).toHaveBeenCalledWith('new: ', [{ nac: "1" }], 'object');
    });

    it('logs parsed data for debugging', () => {
      const configuration = {
        Configuration: JSON.stringify([{ nac: "1" }])
      };
      
      findOptionsToAssignRole(configuration);
      
      expect(console.log).toHaveBeenCalledWith('item : ', { nac: "1" });
      expect(console.log).toHaveBeenCalledWith('result : ', { nac: true });
    });
  });
});
