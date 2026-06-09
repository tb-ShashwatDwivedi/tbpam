export const fetchUserSystemPermissions = async (username) => {
  try {
    const backendUrl = localStorage.getItem('BACKEND_URL');
    const token = localStorage.getItem('access_token');
    const tbpamToken = localStorage.getItem('pam_token');
    
    if (!backendUrl || !token || !username) {
      console.error('❌ Missing required data:', { 
        backendUrl: backendUrl || 'NOT FOUND', 
        token: token ? 'EXISTS' : 'NOT FOUND', 
        username: username || 'NOT FOUND' 
      });
      return [];
    }

    const url = `${backendUrl}/v1/tbpam/users/${username}/effective-permissions`;
      
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'access_token': token,
        'tbpam_token': tbpamToken
      }
    });

  
    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Error details:', errorText);
      return [];
    }

    const data = await response.json();
    
    if (data?.success && data?.data?.systemPermissions) {
      console.log('🎯 System Permissions Found:', data.data.systemPermissions);
      return data.data.systemPermissions || [];
    }
    
    return [];
  } catch (error) {
    console.error('❌ Error fetching user permissions:', error);
    return [];
  }
};

export const getUserSystemPermissionsFromStorage = () => {
  try {
    const permissions = sessionStorage.getItem('userSystemPermissions');
    return permissions ? JSON.parse(permissions) : [];
  } catch (error) {
    console.error('Error reading permissions from storage:', error);
    return [];
  }
};

export const setUserSystemPermissionsToStorage = (permissions) => {
  try {
    sessionStorage.setItem('userSystemPermissions', JSON.stringify(permissions));
  } catch (error) {
    console.error('Error saving permissions to storage:', error);
  }
};

export const clearUserSystemPermissions = () => {
  try {
    sessionStorage.removeItem('userSystemPermissions');
  } catch (error) {
    console.error('Error clearing permissions from storage:', error);
  }
};
