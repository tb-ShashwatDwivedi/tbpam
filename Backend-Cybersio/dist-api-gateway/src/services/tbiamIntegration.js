const axios = require('axios');
const https = require('https');
const config = require('../config/config');
const logger = require('../utils/logger');
const { getHealthyServiceTarget } = require('../utils/healthyServiceTarget');

/**
 * Get TBIAM service URL (first healthy target from TBIAM_SERVICE_URL list).
 */
const getTbiamServiceUrl = async () => {
  try {
    const target = await getHealthyServiceTarget({
      serviceName: 'tbiam',
      envVarName: 'TBIAM_SERVICE_URL',
      fallbackTarget: config.services?.tbiam?.url || 'https://192.168.0.49:9001',
      healthPath: config.services?.tbiam?.healthEndpoint || '/health'
    });

    if (!target) {
      throw new Error('TBIAM service is not healthy');
    }

    return target;
  } catch (error) {
    logger.error('Failed to get TBIAM service URL', { error: error.message });
    throw error;
  }
};

/**
 * Create axios instance with rejectUnauthorized: false for HTTPS
 */
const createTbiamAxiosInstance = () => {
  const httpsAgent = new https.Agent({
    rejectUnauthorized: false
  });

  return axios.create({
    httpsAgent,
    timeout: 30000 // 30 seconds timeout for TBIAM operations
  });
};

/**
 * Generic TBIAM API call
 */
const callTbiamApi = async (method, endpoint, params = {}, data = null) => {
  try {
    const tbiamUrl = await getTbiamServiceUrl();
    const axiosInstance = createTbiamAxiosInstance();
    
    const config = {
      method,
      url: `${tbiamUrl}${endpoint}`,
      params,
      ...(data && { data })
    };

    logger.info('Calling TBIAM API', {
      method,
      endpoint,
      url: `${tbiamUrl}${endpoint}`,
      hasData: !!data
    });

    const response = await axiosInstance(config);
    // console.log('response.data>>>>>>>>', response);
    
    logger.info('TBIAM API call successful', {
      method,
      endpoint,
      status: response.status
    });

    return response.data;
  } catch (error) {
    logger.error('TBIAM API call failed', {
      method,
      endpoint,
      error: error.message,
      status: error.response?.status,
      statusText: error.response?.statusText
    });
    throw error;
  }
};

/**
 * Authentication & Access Management
 */

// Access Tokens
const getAccessToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/getAccessToken', params, data);
};

const getUserAccessToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/getUserAccessToken', params, data);
};

const getServiceAccountToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/getServiceAccountToken', params, data);
};

const retrieveUserToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/retrieveUserToken', params, data);
};

// Authentication Management
const getAuthenticationFlowById = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getAuthenticationFlowById', params);
};

const updateAuthenticationFlow = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/updateAuthenticationFlow', params, data);
};

const deleteAuthenticationFlow = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/deleteAuthenticationFlow', params);
};

const addAuthenticationExecution = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/addAuthenticationExecution', params, data);
};

const registerRequiredAction = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/registerRequiredAction', params, data);
};

const getRequiredActions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getRequiredActions', params);
};

const getUnregisteredRequiredActions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getUnregisteredRequiredActions', params);
};

const lowerRequiredActionPriority = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/lowerRequiredActionPriority', params, data);
};

const raiseRequiredActionPriority = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/raiseRequiredActionPriority', params, data);
};

const updateRequiredAction = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/updateRequiredAction', params, data);
};

const deleteRequiredAction = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/deleteRequiredAction', params);
};

const requiredActionsForAlias = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/requiredActionsForAlias', params);
};

const newFlowWithNewExecutionToExistingFlow = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/newFlowWithNewExecutionToExistingFlow', params, data);
};

const deleteAuthenticationExecution = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/authenticationExecution', params);
};

const updateAuthenticatorConfiguration = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/authenticatorConfiguration', params, data);
};

const addAuthenticatorConfiguration = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/authenticatorConfiguration', params, data);
};

const deleteAuthenticatorConfiguration = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/authenticatorConfiguration', params);
};

const deleteBruteForceUsers = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/bruteForceUsers', params);
};

const deleteBruteForceForASpecificUser = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/bruteForceForASpecificUser', params);
};

const getBruteForceForASpecificUserCopy = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/bruteForceForASpecificUserCopy', params);
};

/**
 * Realms Management
 */

const getRealms = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getRealms', params);
};

const getRealmsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realms', params);
};

const createRealm = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/realm', params, data);
};

const updateRealm = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/realm', params, data);
};

const getRealmCount = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realmCount', params);
};

const getRealmsCount = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realm/count', params);
};

const getRealmWiseUsersCount = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realm-users/count', params);
};

/**
 * Users Management
 */

const getUserById = async (id, params = {}) => {
  if(id) {
    return callTbiamApi('GET', `/v1/tbiam/user/${id}`, params);
  }
  return callTbiamApi('GET', '/v1/tbiam/user/', params);
};
 

const createUser = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/user', params, data);
};

const getUserDetails = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user-details/${id}`, params);
};

const deleteUser = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/user/${id}`, params);
};

const updateUser = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/user/${id}`, params, data);
};

const getUserOptions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/userOptions', params);
};

const getUserGroups = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/get-user-groups', params);
};

const getRealmUsers = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realmUsers', params);
};

// User Credentials
const getUserCredentials = async (userId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/credentials/${userId}`, params);
};

const createUserCredentials = async (userId, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/user/credentials/${userId}`, params, data);
};

// User Role Mappings
const getUserRoleMappings = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/role-mappings/${id}`, params);
};

const getUserAvailableRoles = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/available-roles/${id}`, params);
};

const assignRolesToServiceAccount = async ( clientId, userId, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/user/assign-roles-to-service-account?clientId=${clientId}&userId=${userId}`, params, data);
};

const assignRolesToUser = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/user/assign-roles', params, data);
};

const unassignRoles = async (id, data, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/user/unassign-roles/${id}`, params, data);
};

const getSingleUserGroups = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/groups/${id}`, params);
};

const getUserConsent = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/consent/${id}`, params);
};

const getFederatedIdentityInstances = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user/ipl/instances', params);
};

const getFederatedIdentity = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/ipl/${id}`, params);
};

const getUserSession = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/user/session/${id}`, params);
};

const logoutAllSessions = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/user/sessions/${id}`, params, data);
};

const addGroupsToUser = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/user/groups/add', params, data);
};

// Disable User
const disableUser = async (realm, id, data = {}, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/disable-user/${realm}/${id}`, params, data);
};

/**
 * Groups Management
 */

const getGroups = async (id, params = {}) => {
  console.log('id>>>>>>>>', id, params);
  if (id) {
    console.log('id>>>>>>>>', id, params);
    return callTbiamApi('GET', `/v1/tbiam/groups/${id}`, params);
  }
  return callTbiamApi('GET', '/v1/tbiam/groups/', params);
};

const getGroupChildren = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/groups/${id}/children`, params);
};

const getGroupMembers = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/groups/${id}/members`, params);
};

const getGroupRoleMappings = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/groups/${id}/role-mappings`, params);
};

const createGroup = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/groups/', params, data);
};


const deleteGroup = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/groups/${id}`, params);
};

const updateGroup = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/groups/${id}`, params, data);
};

const getGroupUsers = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/groups/users/', params);
};

const addUserToGroup = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/groups/users/add', params, data);
};

const removeUserFromGroup = async (data, params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/groups/users', params, data);
};

const getGroupRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/groups/roles/', params);
};

const addRoleToGroup = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/groups/roles', params, data);
};

const deleteRoleFromGroup = async (data, params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/groups/roles', params, data);
};

const getGroupById = async (realmName, groupId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/getGroupById/${realmName}/${groupId}`, params);
};

const getGroupCount = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getGroupCount', params);
};

/**
 * Roles Management
 */

const getRealmRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realm_roles', params);
};

const createRealmRole = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/realm_role', params, data);
};

const updateRealmRole = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/realm_role/${id}`, params, data);
};

const deleteRealmRole = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/realm_role/${id}`, params);
};

const getSingleRealmRole = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/realm_role/${id}`, params);
};

const getRealmRolesById = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/realm_roles/${id}`, params);
};

const getCustomRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getCustomRoles', params);
};

const getUserListByRole = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getUserListByRole', params);
};

const getRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/roles', params);
};

/**
 * Clients Management
 */

const getAllClients = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/clients', params);
};

const getSingleClient = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_item/${id}`, params);
};

const createClient = async (data, params = {}) => {
  console.log('data>>>>>>>>', data, params);
  return callTbiamApi('POST', '/v1/tbiam/client', params, data);
};

const updateClient = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/client/${id}`, params, data);
};

const deleteClient = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/client/${id}`, params);
};

// Client Keys & Certificates
const getClientKeys = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_keys/${id}`, params);
};

const generateNewKey = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/client_key/${id}`, params, data);
};

const importClientKey = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/import_client_key/${id}`, params, data);
};

const getKeystoreFileForClient = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/keystoreFileForClient', params, data);
};

const uploadCertificateAndEventuallyPrivateKey = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/uploadCertificateAndEventuallyPrivateKey', params, data);
};

const uploadCertificateNotPrivateKey = async (params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/uploadCertificateNotPrivateKey', params);
};

const generateNewKeypairAndCertificate = async (params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/generateNewKeypairAndCertificate', params);
};

const generateNewCertificateWithNewKeyPair = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/generateNewCertificateWithNewKeyPair', params, data);
};

// Client Secrets & Authentication
const getClientSecret = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_secret/${id}`, params);
};

const regenerateClientSecret = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/regenerate_client_secret/${id}`, params, data);
};

const getClientAuthenticatorProviders = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client_authenticator_providers', params);
};

const updateClientAuthenticator = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/client_authenticator/${id}`, params, data);
};

const regenerateRegistrationAccessToken = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/regenerate_registration_access_token/${id}`, params, data);
};

// Client Roles & Scopes
const getClientRoles = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_roles/${id}`, params);
};

const createClientRole = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/client_role/${id}`, params, data);
};

const deleteClientRole = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/client_role/${id}`, params);
};

const getClientScopes = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client_scopes', params);
};

const createClientScope = async (clientId, clientScopeId, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/client_scope/${clientId}/${clientScopeId}`, params, data);
};

const deleteClientScope = async (clientId, clientScopeId, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/client_scope/${clientId}/${clientScopeId}`, params);
};

// Client Sessions & Events
const getClientSessions = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_sessions/${id}`, params);
};

const getClientEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client_events', params);
};

const getClientAdvanced = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client_advanced', params);
};

const createAdvancedSettings = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/client_advanced/${id}`, params, data);
};

// Client Service Account
const getServiceAccountRoles = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/service_account_roles/${id}`, params);
};
const getserviceaccountuser = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/getserviceaccountuser/${id}`, params);
};

const getAssignRoles = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/assign_roles/${id}`, params);
};

const assignRolesToClient = async (clientId, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/assign_roles/${clientId}`, params, data);
};

const unassignRole = async (clientId, clientAccountId, data, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/unAssign_role/${clientId}/${clientAccountId}`, params, data);
};

const downloadAdaptorConfigs = async (clientId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/client_download_adaptor_configs/${clientId}`, params);
};

/**
 * Sessions Management
 */

const getSessions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getSessions', params);
};

const getActiveSessions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getActiveSessions', params);
};

const getActiveSessionsByRealmAndClient = async (realmName, clientId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/getActiveSessions/realms/${realmName}/clientId/${clientId}`, params);
};

const getAllSessions = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/sessions', params);
};

const deleteSession = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/session/${id}`, params);
};

const getActiveSessionsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/ActiveSessions', params);
};

/**
 * Events & Monitoring
 */

const getAuthenticationHistory = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getAuthenticationHistory', params);
};

const getAdminEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/adminEvents', params);
};

const getAdminEventsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getAdminEvents', params);
};

const getUserEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/events/user', params);
};

const getUserManagementEvents = async (userId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/events/user-management/${userId}`, params);
};

const getAdminEventsList2 = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/events/admin', params);
};

const getLoginEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/getLoginEvents', params);
};

const sysCheck = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/sysCheck', params, data);
};

/**
 * Dashboard
 */

const getDashboardOverview = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/dashboard/overview', params);
};

/**
 * Real Info
 */

const getRealInfo = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/realinfo', params);
};

/**
 * Initial Access Tokens
 */

const createNewInitialAccessToken = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/createNewInitialAccessToken', params, data);
};

const getNewInitialAccessTokens = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/newInitialAccessTokens', params);
};

const deleteInitialAccessToken = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/initialAccessTokenWithId/${id}`, params);
};

/**
 * Authentication Data & Integration
 */

const getAuthenticationData = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/authenticationData', params, data);
};

const getIntegrated = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/integrated', params);
};

/**
 * Realm Settings
 */

// Keys & Security
const getKeysForRealmSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/keys/realm/settings', params);
};

const getAddProviderListForEvents = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/keys/add-provider/realm/settings', params);
};

const addProviderForEvents = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/keys/add-provider/realm/settings', params, data);
};

const deleteProviderForEvents = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/key/add-provider/realm/settings/${id}`, params);
};

const getSecurityDefenses = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/security/defenses/realm/settings', params);
};

const updateSecurityDefenses = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/security/defenses/realm/settings', params, data);
};

// Login & Email Settings
const getLoginSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/login/realm/settings', params);
};

const updateLoginSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/login/realm/settings', params, data);
};

const getEmailSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/email/realm/settings', params);
};

const updateEmailSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/email/realm/settings', params, data);
};

const testEmailConnection = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/email/test-conn/realm/settings', params, data);
};

// Theme & Events Settings
const getThemeSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/theme/realm/settings', params);
};

const updateThemeSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/theme/realm/settings', params, data);
};

const getEventsSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/events/realm/settings', params);
};

const updateEventsSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/events/realm/settings', params, data);
};

const clearUserEvents = async (data, params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/clear-user-events/realm/settings', params, data);
};

const clearAdminEvents = async (data, params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/clear-admin-events/realm/settings', params, data);
};

const addSavedTypesForEvents = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/add-saved-types/events/realm/settings', params, data);
};

// Sessions & Tokens Settings
const getSessionsSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/sessions/realm/settings', params);
};

const updateSessionsSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/sessions/realm/settings', params, data);
};

const getTokensSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/tokens/realm/settings', params);
};

const updateTokensSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/tokens/realm/settings', params, data);
};

// Client Policies & User Profile
const getClientPolicies = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/client/policies/realm/settings', params);
};

const createClientPolicies = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/client/policies/realm/settings', params, data);
};

const getUserProfileSettings = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user-profile/realm/settings', params);
};

const updateUserProfileSettings = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/user-profile/realm/settings', params, data);
};

const deleteUserProfileSettings = async (params = {}) => {
  return callTbiamApi('DELETE', '/v1/tbiam/user-profile/realm/settings', params);
};

// User Registration Settings
const getUserRegistrationRoles = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user-registration/roles/realm/settings', params);
};

const getUserRegistrationGroups = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user-registration/groups/realm/settings', params);
};

const getUserRegistrationGroupsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/user-registration/groups/realm/settings/groups-list', params);
};

const addGroupsToUserRegistration = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/user-registration/groups/realm/settings/add-groups', params, data);
};

const unassignRoleFromUserRegistration = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/user-registration/roles/unassign/realm/settings/${id}`, params);
};

const unassignGroupFromUserRegistration = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/user-registration/groups/unassign/realm/settings/${id}`, params);
};

const getAssignRolesList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/assign-roles-list/roles/realm/settings', params);
};

const getAssignGroupsList = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/assign-groups-list/groups/realm/settings', params);
};

const assignRolesToUserRegistration = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/assign-roles/roles/realm/settings', params, data);
};

/**
 * Authentication Flows
 */

const getAuthenticationFlows = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/flows/authentication', params);
};

const createAuthenticationFlow = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/flow/authentication', params, data);
};

const deleteAuthenticationFlowById = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/flow/authentication/${id}`, params);
};

const getFlowExecutions = async (alias, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/flow/executions/authentication/${alias}`, params);
};

const updateExecution = async (flowName, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/flow/executions/authentication/${flowName}`, params, data);
};

const deleteExecution = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/flow/executions/authentication/${id}`, params);
};

const getExecutionConfig = async (authenticationConfig, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/flow/execution/config/get/authentication/${authenticationConfig}`, params);
};

const saveExecutionConfig = async (executionId, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/flow/execution/config/save/authentication/${executionId}`, params, data);
};

const getAuthProvidersList = async (alias, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/flow/add-step/auth-providers-list/authentication/${alias}`, params);
};

const addStepToFlow = async (flowName, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/flow/add-step/authentication/${flowName}`, params, data);
};

const addSubflow = async (flowAlias, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/flow/add-subflow/authentication/${flowAlias}`, params, data);
};

const getRequiredActionsForAuth = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/required-actions/authentication', params);
};

// Copy Authentication Flow
const copyAuthenticationFlow = async (flowAlias, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/flow/copy/authentication/${flowAlias}`, params, data);
};

const updateRequiredActionForAuth = async (aliasName, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/required-action/authentication/${aliasName}`, params, data);
};

const getAuthenticationConfig = async (providerId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/config/authentication/${providerId}`, params);
};

const getConfigSetting = async (providerId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/config-setting/authentication/${providerId}`, params);
};

const updateConfigSetting = async (providerId, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/config-setting/authentication/${providerId}`, params, data);
};

const getAuthenticationPolicies = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/policies/authentication', params);
};

const updateAuthenticationPolicies = async (data, params = {}) => {
  return callTbiamApi('PUT', '/v1/tbiam/policies/authentication', params, data);
};

/**
 * Identity Providers (IDP)
 */

const getIdpInstances = async (params = {}) => {
  return callTbiamApi('GET', '/v1/tbiam/instances/idp', params);
};

const createIdpInstance = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/instance/idp', params, data);
};

const deleteIdpInstance = async (providerId, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/instance/idp/${providerId}`, params);
};

const getSingleInstanceSettings = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance/idp/${id}`, params);
};

const updateSingleInstanceSettings = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/single-instance/idp/${id}`, params, data);
};

const getMappersList = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance-mappers-list/idp/${id}`, params);
};

const getMapperTypes = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance-mapper-types/idp/${id}`, params);
};

const createMapper = async (id, data, params = {}) => {
  return callTbiamApi('POST', `/v1/tbiam/single-instance-mapper/idp/${id}`, params, data);
};

const getMapperDetails = async (id, mapperId, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance-mapper-details/idp/${id}/${mapperId}`, params);
};

const updateMapperDetails = async (id, mapperId, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/single-instance-mapper-details/idp/${id}/${mapperId}`, params, data);
};

const deleteMapperDetails = async (id, mapperId, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/single-instance-mapper-details/idp/${id}/${mapperId}`, params);
};

const getAdminEventsForInstance = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-instance-admin-events/idp/${id}`, params);
};

const importConfigForMetadata = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/instance/idp/import-config', params, data);
};

/**
 * User Federation
 */

const getUserFederationComponents = async (realmName, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/components/user-federation/${realmName}`, params);
};

const createSingleComponent = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/single-component/user-federation', params, data);
};

const deleteSingleComponent = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/single-component/user-federation/${id}`, params);
};

const getSingleComponent = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-component/user-federation/${id}`, params);
};

const updateSingleComponent = async (id, data, params = {}) => {
  return callTbiamApi('PUT', `/v1/tbiam/single-component/user-federation/${id}`, params, data);
};

const getComponentMappers = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-component-mappers/user-federation/${id}`, params);
};

const getMapperOptions = async (id, params = {}) => {
  return callTbiamApi('GET', `/v1/tbiam/single-component-mapper-options/user-federation/${id}`, params);
};

const createComponentMapper = async (data, params = {}) => {
  return callTbiamApi('POST', '/v1/tbiam/single-component-mapper/user-federation', params, data);
};

const deleteComponentMapper = async (id, params = {}) => {
  return callTbiamApi('DELETE', `/v1/tbiam/single-component-mapper/user-federation/${id}`, params);
};

/**
 * Periodic User Count Update
 * Fetches user count from TBIAM and updates the products table
 */
const updateUserCount = async () => {
  try {
    const { query } = require('../database/db');
    
    // Get realm from environment variable
    const realm = process.env.IAM_REALM;
    const productId = process.env.TBIAM_PRODUCT_ID;
    
    if (!realm || !productId) {
      logger.warn('Missing environment variables for user count update', {
        realm: !!realm,
        productId: !!productId
      });
      return;
    }

    // Call TBIAM API to get users
    const params = { realm };
    const response = await callTbiamApi('GET', '/v1/tbiam/user/', params);
    
    // Extract total count from pagination
    const totalUsers = response?.pagination?.total || 0;
    
    logger.info('Updating user count', {
      realm,
      productId,
      totalUsers
    });

    // Update the products table with current user count
    const updateQuery = `
      UPDATE products 
      SET current_users = $1
      WHERE product_id = $2
    `;
    
    await query(updateQuery, [totalUsers, productId], { isWrite: true });
    
    logger.info('User count updated successfully', {
      productId,
      currentUsers: totalUsers
    });

  } catch (error) {
    logger.error('Failed to update user count', {
      error: error.message,
      stack: error.stack
    });
  }
};

/**
 * Start periodic user count updates
 * Runs every 30 seconds
 */
const startUserCountUpdate = () => {
  logger.info('Starting periodic user count updates (every 30 seconds)');
  
  // Run immediately on startup
  updateUserCount();
  
  // Set up interval for every 30 seconds
  setInterval(updateUserCount, 30000);
};

module.exports = {
  getTbiamServiceUrl,
  // Access Tokens
  getAccessToken,
  getUserAccessToken,
  getServiceAccountToken,
  retrieveUserToken,
  
  // Authentication Management
  getAuthenticationFlowById,
  updateAuthenticationFlow,
  deleteAuthenticationFlow,
  addAuthenticationExecution,
  registerRequiredAction,
  getRequiredActions,
  getUnregisteredRequiredActions,
  lowerRequiredActionPriority,
  raiseRequiredActionPriority,
  updateRequiredAction,
  deleteRequiredAction,
  requiredActionsForAlias,
  newFlowWithNewExecutionToExistingFlow,
  deleteAuthenticationExecution,
  updateAuthenticatorConfiguration,
  addAuthenticatorConfiguration,
  deleteAuthenticatorConfiguration,
  deleteBruteForceUsers,
  deleteBruteForceForASpecificUser,
  getBruteForceForASpecificUserCopy,
  
  // Realms Management
  getRealms,
  getRealmsList,
  createRealm,
  updateRealm,
  getRealmCount,
  getRealmsCount,
  getRealmWiseUsersCount,
  
  // Users Management
  getUserById,
  createUser,
  getUserDetails,
  deleteUser,
  updateUser,
  getUserOptions,
  getUserGroups,
  getRealmUsers,
  getUserCredentials,
  createUserCredentials,
  getUserRoleMappings,
  getUserAvailableRoles,
  assignRolesToUser,
  unassignRoles,
  getSingleUserGroups,
  getUserConsent,
  getFederatedIdentityInstances,
  getFederatedIdentity,
  getUserSession,
  logoutAllSessions,
  addGroupsToUser,
  disableUser,

  
  // Groups Management
  getGroups,
  getGroupChildren,
  getGroupMembers,
  getGroupRoleMappings,
  createGroup,
  deleteGroup,
  updateGroup,
  getGroupUsers,
  addUserToGroup,
  removeUserFromGroup,
  getGroupRoles,
  addRoleToGroup,
  deleteRoleFromGroup,
  getGroupById,
  getGroupCount,
  
  // Roles Management
  getRealmRoles,
  createRealmRole,
  updateRealmRole,
  deleteRealmRole,
  getSingleRealmRole,
  getRealmRolesById,
  getCustomRoles,
  getUserListByRole,
  getRoles,

  
  // Clients Management
  getAllClients,
  getSingleClient,
  createClient,
  updateClient,
  deleteClient,
  getClientKeys,
  generateNewKey,
  importClientKey,
  getKeystoreFileForClient,
  uploadCertificateAndEventuallyPrivateKey,
  uploadCertificateNotPrivateKey,
  generateNewKeypairAndCertificate,
  generateNewCertificateWithNewKeyPair,
  getClientSecret,
  regenerateClientSecret,
  getClientAuthenticatorProviders,
  updateClientAuthenticator,
  regenerateRegistrationAccessToken,
  getClientRoles,
  createClientRole,
  deleteClientRole,
  getClientScopes,
  createClientScope,
  deleteClientScope,
  getClientSessions,
  getClientEvents,
  getClientAdvanced,
  createAdvancedSettings,
  getServiceAccountRoles,
  assignRolesToServiceAccount,
  getAssignRoles,
  unassignRole,
  downloadAdaptorConfigs,
  
  // Sessions Management
  getSessions,
  getActiveSessions,
  getActiveSessionsByRealmAndClient,
  getAllSessions,
  deleteSession,
  getActiveSessionsList,
  
  // Events & Monitoring
  getAuthenticationHistory,
  getAdminEvents,
  getAdminEventsList,
  getUserEvents,
  getUserManagementEvents,
  getAdminEventsList2,
  getLoginEvents,
  sysCheck,
  getDashboardOverview,
  getRealInfo,
  
  // Initial Access Tokens
  createNewInitialAccessToken,
  getNewInitialAccessTokens,
  deleteInitialAccessToken,
  
  // Authentication Data & Integration
  getAuthenticationData,
  getIntegrated,

  assignRolesToClient,
  
  // Realm Settings
  getKeysForRealmSettings,
  getAddProviderListForEvents,
  addProviderForEvents,
  deleteProviderForEvents,
  getSecurityDefenses,
  updateSecurityDefenses,
  getLoginSettings,
  updateLoginSettings,
  getEmailSettings,
  updateEmailSettings,
  testEmailConnection,
  getThemeSettings,
  updateThemeSettings,
  getEventsSettings,
  updateEventsSettings,
  clearUserEvents,
  clearAdminEvents,
  addSavedTypesForEvents,
  getSessionsSettings,
  updateSessionsSettings,
  getTokensSettings,
  updateTokensSettings,
  getClientPolicies,
  createClientPolicies,
  getUserProfileSettings,
  updateUserProfileSettings,
  deleteUserProfileSettings,
  getUserRegistrationRoles,
  getUserRegistrationGroups,
  getUserRegistrationGroupsList,
  addGroupsToUserRegistration,
  unassignRoleFromUserRegistration,
  unassignGroupFromUserRegistration,
  getAssignRolesList,
  getAssignGroupsList,
  assignRolesToUserRegistration,
  
  // Authentication Flows
  getAuthenticationFlows,
  createAuthenticationFlow,
  deleteAuthenticationFlowById,
  getFlowExecutions,
  updateExecution,
  deleteExecution,
  getExecutionConfig,
  saveExecutionConfig,
  getAuthProvidersList,
  addStepToFlow,
  addSubflow,
  copyAuthenticationFlow,
  getRequiredActionsForAuth,
  updateRequiredActionForAuth,
  getAuthenticationConfig,
  getConfigSetting,
  updateConfigSetting,
  getAuthenticationPolicies,
  updateAuthenticationPolicies,
  
  // Identity Providers
  getIdpInstances,
  createIdpInstance,
  deleteIdpInstance,
  getSingleInstanceSettings,
  updateSingleInstanceSettings,
  getMappersList,
  getMapperTypes,
  createMapper,
  getMapperDetails,
  updateMapperDetails,
  deleteMapperDetails,
  getAdminEventsForInstance,
  importConfigForMetadata,
  
  // User Federation
  getUserFederationComponents,
  createSingleComponent,
  deleteSingleComponent,
  getSingleComponent,
  updateSingleComponent,
  getComponentMappers,
  getMapperOptions,
  createComponentMapper,
  deleteComponentMapper,
  
  // Periodic User Count Update
  updateUserCount,
  startUserCountUpdate,
  getserviceaccountuser
};
