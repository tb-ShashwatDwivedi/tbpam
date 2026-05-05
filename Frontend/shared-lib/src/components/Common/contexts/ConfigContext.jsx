import React, { createContext, useContext, useState, useEffect } from 'react';

const ConfigContext = createContext();

export const useConfig = () => {
  const context = useContext(ConfigContext);
  if (!context) {
    throw new Error('useConfig must be used within a ConfigProvider');
  }
  return context;
};

const defaultConfig = {
  siem: {
    enabled: true,
    modules: {
      discover: { enabled: true, permissions: ['read', 'write'] },
      endpointSecurity: { enabled: true, permissions: ['read'] },
      threatDetection: { enabled: true, permissions: ['read'] },
      securityOperations: { enabled: true, permissions: ['read'] },
      cloudSecurity: { enabled: true, permissions: ['read'] }
    }
  },
  user: {
    role: 'admin',
    permissions: ['read', 'write', 'admin']
  }
};

export const ConfigProvider = ({ children }) => {
  const [config, setConfig] = useState(defaultConfig);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        await new Promise(resolve => setTimeout(resolve, 300));
        setConfig(defaultConfig);
      } catch (error) {
        console.error('Failed to load configuration:', error);
      } finally {
        setLoading(false);
      }
    };
    loadConfig();
  }, []);

  const hasPermission = (module, permission) => {
    const moduleConfig = config.siem.modules[module];
    if (!moduleConfig || !moduleConfig.enabled) return false;
    return config.user.permissions.includes(permission) && moduleConfig.permissions.includes(permission);
  };

  const isModuleEnabled = (module) => {
    return config.siem.enabled && config.siem.modules[module]?.enabled;
  };

  return (
    <ConfigContext.Provider value={{ config, loading, hasPermission, isModuleEnabled, setConfig }}>
      {children}
    </ConfigContext.Provider>
  );
};


