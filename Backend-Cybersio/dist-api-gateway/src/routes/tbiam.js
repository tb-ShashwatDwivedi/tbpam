const express = require('express');
const { body, param, query } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const tbiamIntegration = require('../services/tbiamIntegration');
const logger = require('../utils/logger');

const router = express.Router();
const { enforceLicense } = require('../middleware/licenseMiddleware');

/**
 * TBIAM (Identity and Access Management) Routes
 * Base Path: /v1/tbiam
 */

/**
 * Health Check
 */
router.get('/health', asyncHandler(async (req, res) => {
  res.json({
    service: 'TBIAM',
    status: 'OK',
    timestamp: new Date().toISOString()
  });
}));

/**
 * Authentication & Access Management
 */

// Access Tokens
router.post('/getAccessToken', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAccessToken(req.body, req.query);
  res.json(result);
}));

router.post('/getUserAccessToken', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserAccessToken(req.body, req.query);
  res.json(result);
}));

router.post('/getServiceAccountToken', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getServiceAccountToken(req.body, req.query);
  res.json(result);
}));

router.post('/retrieveUserToken', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.retrieveUserToken(req.body, req.query);
  res.json(result);
}));

// Authentication Management
router.get('/getAuthenticationFlowById', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAuthenticationFlowById(req.query);
  res.json(result);
}));

router.put('/updateAuthenticationFlow', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateAuthenticationFlow(req.body, req.query);
  res.json(result);
}));

router.delete('/deleteAuthenticationFlow', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.deleteAuthenticationFlow(req.query);
  res.json(result);
}));

router.post('/addAuthenticationExecution', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.addAuthenticationExecution(req.body, req.query);
  res.json(result);
}));

router.post('/registerRequiredAction', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.registerRequiredAction(req.body, req.query);
  res.json(result);
}));

router.get('/getRequiredActions', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRequiredActions(req.query);
  res.json(result);
}));

router.get('/getUnregisteredRequiredActions', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUnregisteredRequiredActions(req.query);
  res.json(result);
}));

router.post('/lowerRequiredActionPriority', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.lowerRequiredActionPriority(req.body, req.query);
  res.json(result);
}));

router.post('/raiseRequiredActionPriority', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.raiseRequiredActionPriority(req.body, req.query);
  res.json(result);
}));

router.put('/updateRequiredAction', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateRequiredAction(req.body, req.query);
  res.json(result);
}));

router.delete('/deleteRequiredAction', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.deleteRequiredAction(req.query);
  res.json(result);
}));

router.get('/requiredActionsForAlias', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.requiredActionsForAlias(req.query);
  res.json(result);
}));

router.post('/newFlowWithNewExecutionToExistingFlow', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.newFlowWithNewExecutionToExistingFlow(req.body, req.query);
  res.json(result);
}));

router.delete('/authenticationExecution', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.deleteAuthenticationExecution(req.query);
  res.json(result);
}));

router.put('/authenticatorConfiguration', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateAuthenticatorConfiguration(req.body, req.query);
  res.json(result);
}));

router.post('/authenticatorConfiguration', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.addAuthenticatorConfiguration(req.body, req.query);
  res.json(result);
}));

router.delete('/authenticatorConfiguration', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.deleteAuthenticatorConfiguration(req.query);
  res.json(result);
}));

router.delete('/bruteForceUsers', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.deleteBruteForceUsers(req.query);
  res.json(result);
}));

router.delete('/bruteForceForASpecificUser', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.deleteBruteForceForASpecificUser(req.query);
  res.json(result);
}));

router.get('/bruteForceForASpecificUserCopy', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getBruteForceForASpecificUserCopy(req.query);
  res.json(result);
}));

/**
 * Realms Management
 */

router.get('/getRealms', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRealms(req.query);
  res.json(result);
}));

router.get('/realms', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRealmsList(req.query);
  res.json(result);
}));

router.post('/realm', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createRealm(req.body, req.query);
  res.json(result);
}));

router.put('/realm', asyncHandler(async (req, res) => {
  const { realm } = req.query;
  const realmData = req.body;
  const result = await tbiamIntegration.updateRealm(realmData, req.query);
  res.json(result);
}));

router.get('/realmCount', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRealmCount(req.query);
  res.json(result);
}));

router.get('/realm/count', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRealmsCount(req.query);
  res.json(result);
}));

router.get('/realm-users/count', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRealmWiseUsersCount(req.query);
  res.json(result);
}));

router.get('/realinfo', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRealInfo(req.query);
  res.json(result);
}));

/**
 * Users Management
 */

router.get('/user/:id?', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getUserById(id, req.query);
  res.json(result);
}));

router.post('/user',enforceLicense({ type: 'user' }), asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createUser(req.body, req.query);
  res.json(result);
}));
// router.post('/user', enforceLicense({ type: 'user' }), asyncHandler(async (req, res) => {
//   const result = await tbiamIntegration.createUser(req.body, req.query);
//   res.json(result);
// }));

router.get('/user-details/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getUserDetails(id, req.query);
  res.json(result);
}));

router.delete('/user/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteUser(id, req.query);
  res.json(result);
}));

router.put('/user/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.updateUser(id, req.body, req.query);
  res.json(result);
}));

// Disable User
router.put('/disable-user/:realm/:id', asyncHandler(async (req, res) => {
  const { realm, id } = req.params;
  const result = await tbiamIntegration.disableUser(realm, id, req.body, req.query);
  res.json(result);
}));

router.get('/userOptions', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserOptions(req.query);
  res.json(result);
}));

router.get('/get-user-groups', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserGroups(req.query);
  res.json(result);
}));

router.get('/realmUsers', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRealmUsers(req.query);
  res.json(result);
}));

// User Credentials
router.get('/user/credentials/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const result = await tbiamIntegration.getUserCredentials(userId, req.query);
  res.json(result);
}));

router.put('/user/credentials/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const result = await tbiamIntegration.createUserCredentials(userId, req.body, req.query);
  res.json(result);
}));

// User Role Mappings
router.get('/user/role-mappings/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getUserRoleMappings(id, req.query);
  res.json(result);
}));

router.get('/user/available-roles/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getUserAvailableRoles(id, req.query);
  res.json(result);
}));

router.post('/user/assign-roles/:clientId/:userId', asyncHandler(async (req, res) => {
  const { clientId  ,userId} = req.params;
  const result = await tbiamIntegration.assignRolesToServiceAccount( clientId, userId, req.body, req.query);
  res.json(result);
}));

router.post('/user/assign-roles', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.assignRolesToUser(req.body, req.query);
  res.json(result);
}));

router.delete('/user/unassign-roles/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.unassignRoles(id, req.body, req.query);
  res.json(result);
}));

router.get('/user/groups/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getSingleUserGroups(id, req.query);
  res.json(result);
}));

router.get('/user/consent/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getUserConsent(id, req.query);
  res.json(result);
}));

router.get('/user/ipl/instances', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getFederatedIdentityInstances(req.query);
  res.json(result);
}));

router.get('/user/ipl/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getFederatedIdentity(id, req.query);
  res.json(result);
}));

router.get('/user/session/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getUserSession(id, req.query);
  res.json(result);
}));

router.post('/user/sessions/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.logoutAllSessions(id, req.body, req.query);
  res.json(result);
}));

router.put('/user/groups/add', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.addGroupsToUser(req.body, req.query);
  res.json(result);
}));

/**
 * Groups Management
 */

router.get('/groups/:id?', asyncHandler(async (req, res) => {
  const { id } = req?.params;
  const result = await tbiamIntegration.getGroups(id, req.query);
  res.json(result);
}));

router.get('/groups/:id/children', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getGroupChildren(id, req.query);
  res.json(result);
}));

router.get('/groups/:id/members', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getGroupMembers(id, req.query);
  res.json(result);
}));

router.get('/groups/:id/role-mappings', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getGroupRoleMappings(id, req.query);
  res.json(result);
}));

router.post('/groups/', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createGroup(req.body, req.query);
  res.json(result);
}));


router.delete('/groups/:id', asyncHandler(async (req, res) => {
  const { id } = req?.params;
  const result = await tbiamIntegration.deleteGroup(id, req.query);
  res.json(result);
}));

router.put('/groups/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.updateGroup(id, req.body, req.query);
  res.json(result);
}));

router.get('/groups/users/', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getGroupUsers(req.query);
  res.json(result);
}));

router.put('/groups/users/add', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.addUserToGroup(req.body, req.query);
  res.json(result);
}));

router.delete('/groups/users', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.removeUserFromGroup(req.body, req.query);
  res.json(result);
}));

router.get('/groups/roles/', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getGroupRoles(req.query);
  res.json(result);
}));

router.post('/groups/roles', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.addRoleToGroup(req.body, req.query);
  res.json(result);
}));

router.delete('/groups/roles', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.deleteRoleFromGroup(req.body, req.query);
  res.json(result);
}));

router.get('/getGroupById/:realmName/:groupId', asyncHandler(async (req, res) => {
  const { realmName, groupId } = req.params;
  const result = await tbiamIntegration.getGroupById(realmName, groupId, req.query);
  res.json(result);
}));

router.get('/getGroupCount', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getGroupCount(req.query);
  res.json(result);
}));

/**
 * Roles Management
 */

router.get('/realm_roles', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRealmRoles(req.query);
  res.json(result);
}));

router.post('/realm_role', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createRealmRole(req.body, req.query);
  res.json(result);
}));

router.put('/realm_role/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.updateRealmRole(id, req.body, req.query);
  res.json(result);
}));

router.delete('/realm_role/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteRealmRole(id, req.query);
  res.json(result);
}));

router.get('/realm_role/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getSingleRealmRole(id, req.query);
  res.json(result);
}));

router.get('/realm_roles/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getRealmRolesById(id, req.query);
  res.json(result);
}));

router.get('/getCustomRoles', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getCustomRoles(req.query);
  res.json(result);
}));

router.get('/getUserListByRole', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserListByRole(req.query);
  res.json(result);
}));

router.get('/roles', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRoles(req.query);
  res.json(result);
}));

/**
 * Clients Management
 */

router.get('/clients', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAllClients(req.query);
  res.json(result);
}));

router.get('/client_item/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getSingleClient(id, req.query);
  res.json(result);
}));

router.post('/client', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createClient(req.body, req.query);
  res.json(result);
})); 

router.put('/client/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.updateClient(id, req.body, req.query);
  res.json(result);
}));

router.delete('/client/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteClient(id, req.query);
  res.json(result);
}));

// Client Keys & Certificates
router.get('/client_keys/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getClientKeys(id, req.query);
  res.json(result);
}));

router.post('/client_key/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.generateNewKey(id, req.body, req.query);
  res.json(result);
}));

router.post('/import_client_key/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.importClientKey(id, req.body, req.query);
  res.json(result);
}));

router.post('/keystoreFileForClient', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getKeystoreFileForClient(req.body, req.query);
  res.json(result);
}));

router.post('/uploadCertificateAndEventuallyPrivateKey', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.uploadCertificateAndEventuallyPrivateKey(req.body, req.query);
  res.json(result);
}));

router.post('/uploadCertificateNotPrivateKey', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.uploadCertificateNotPrivateKey(req.query);
  res.json(result);
}));

router.post('/generateNewKeypairAndCertificate', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.generateNewKeypairAndCertificate(req.query);
  res.json(result);
}));

router.post('/generateNewCertificateWithNewKeyPair', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.generateNewCertificateWithNewKeyPair(req.body, req.query);
  res.json(result);
}));

// Client Secrets & Authentication
router.get('/client_secret/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getClientSecret(id, req.query);
  res.json(result);
}));

router.post('/regenerate_client_secret/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.regenerateClientSecret(id, req.body, req.query);
  res.json(result);
}));

router.get('/client_authenticator_providers', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getClientAuthenticatorProviders(req.query);
  res.json(result);
}));

router.put('/client_authenticator/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.updateClientAuthenticator(id, req.body, req.query);
  res.json(result);
}));

router.post('/regenerate_registration_access_token/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.regenerateRegistrationAccessToken(id, req.body, req.query);
  res.json(result);
}));

// Client Roles & Scopes
router.get('/client_roles/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getClientRoles(id, req.query);
  res.json(result);
}));

router.post('/client_role/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.createClientRole(id, req.body, req.query);
  res.json(result);
}));

router.delete('/client_role/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteClientRole(id, req.query);
  res.json(result);
}));

router.get('/client_scopes', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getClientScopes(req.query);
  res.json(result);
}));

router.post('/client_scope/:client_id/:client_scope_id', asyncHandler(async (req, res) => {
  const { client_id, client_scope_id } = req.params;
  const result = await tbiamIntegration.createClientScope(client_id, client_scope_id, req.body, req.query);
  res.json(result);
}));

router.delete('/client_scope/:client_id/:client_scope_id', asyncHandler(async (req, res) => {
  const { client_id, client_scope_id } = req.params;
  const result = await tbiamIntegration.deleteClientScope(client_id, client_scope_id, req.query);
  res.json(result);
}));

// Client Sessions & Events
router.get('/client_sessions/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getClientSessions(id, req.query);
  res.json(result);
}));

router.get('/client_events', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getClientEvents(req.query);
  res.json(result);
}));

router.get('/client_advanced', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getClientAdvanced(req.query);
  res.json(result);
}));

router.put('/client_advanced/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.createAdvancedSettings(id, req.body, req.query);
  res.json(result);
}));

// Client Service Account
router.get('/service_account_roles/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getServiceAccountRoles(id, req.query);
  res.json(result);
}));
router.get('/getserviceaccountuser/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getserviceaccountuser(id, req.query);
  res.json(result);
}));

router.get('/assign_roles/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getAssignRoles(id, req.query);
  res.json(result);
}));
router.post('/assign_roles/:clientId', asyncHandler(async (req, res) => {
  const { clientId } = req.params;
  const result = await tbiamIntegration.assignRolesToClient(clientId, req.body, req.query);
  res.json(result);
}));

router.delete('/unAssign_role/:client_id/:client_account_id', asyncHandler(async (req, res) => {
  const { client_id, client_account_id } = req.params;
  const result = await tbiamIntegration.unassignRole(client_id, client_account_id, req.body, req.query);
  res.json(result);
}));

router.get('/client_download_adaptor_configs/:client_id', asyncHandler(async (req, res) => {
  const { client_id } = req.params;
  const result = await tbiamIntegration.downloadAdaptorConfigs(client_id, req.query);
  res.json(result);
}));

/**
 * Sessions Management
 */

router.get('/getSessions', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getSessions(req.query);
  res.json(result);
}));

router.get('/getActiveSessions', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getActiveSessions(req.query);
  res.json(result);
}));

router.get('/getActiveSessions/realms/:realmName/clientId/:clientId', asyncHandler(async (req, res) => {
  const { realmName, clientId } = req.params;
  const result = await tbiamIntegration.getActiveSessionsByRealmAndClient(realmName, clientId, req.query);
  res.json(result);
}));

router.get('/sessions', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAllSessions(req.query);
  res.json(result);
}));

router.delete('/session/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteSession(id, req.query);
  res.json(result);
}));

router.get('/ActiveSessions', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getActiveSessionsList(req.query);
  res.json(result);
}));

/**
 * Events & Monitoring
 */

router.get('/getAuthenticationHistory', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAuthenticationHistory(req.query);
  res.json(result);
}));

router.get('/adminEvents', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAdminEvents(req.query);
  res.json(result);
}));

router.get('/getAdminEvents', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAdminEventsList(req.query);
  res.json(result);
}));

router.get('/events/user', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserEvents(req.query);
  res.json(result);
}));

router.get('/events/user-management/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const result = await tbiamIntegration.getUserManagementEvents(userId, req.query);
  res.json(result);
}));

router.get('/events/admin', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAdminEventsList2(req.query);
  res.json(result);
}));

router.get('/getLoginEvents', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getLoginEvents(req.query);
  res.json(result);
}));

router.post('/sysCheck', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.sysCheck(req.body, req.query);
  res.json(result);
}));

/**
 * Dashboard
 */

router.get('/dashboard/overview', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getDashboardOverview(req.query);
  res.json(result);
}));

/**
 * Initial Access Tokens
 */

router.post('/createNewInitialAccessToken', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createNewInitialAccessToken(req.body, req.query);
  res.json(result);
}));

router.get('/newInitialAccessTokens', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getNewInitialAccessTokens(req.query);
  res.json(result);
}));

router.delete('/initialAccessTokenWithId/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteInitialAccessToken(id, req.query);
  res.json(result);
}));

/**
 * Authentication Data & Integration
 */

router.post('/authenticationData', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAuthenticationData(req.body, req.query);
  res.json(result);
}));

router.get('/integrated', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getIntegrated(req.query);
  res.json(result);
}));

/**
 * Realm Settings
 */

// Keys & Security
router.get('/keys/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getKeysForRealmSettings(req.query);
  res.json(result);
}));

router.get('/keys/add-provider/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAddProviderListForEvents(req.query);
  res.json(result);
}));

router.post('/keys/add-provider/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.addProviderForEvents(req.body, req.query);
  res.json(result);
}));

router.delete('/key/add-provider/realm/settings/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteProviderForEvents(id, req.query);
  res.json(result);
}));

router.get('/security/defenses/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getSecurityDefenses(req.query);
  res.json(result);
}));

router.put('/security/defenses/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateSecurityDefenses(req.body, req.query);
  res.json(result);
}));

// Login & Email Settings
router.get('/login/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getLoginSettings(req.query);
  res.json(result);
}));

router.put('/login/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateLoginSettings(req.body, req.query);
  res.json(result);
}));

router.get('/email/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getEmailSettings(req.query);
  res.json(result);
}));

router.put('/email/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateEmailSettings(req.body, req.query);
  res.json(result);
}));

router.post('/email/test-conn/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.testEmailConnection(req.body, req.query);
  res.json(result);
}));

// Theme & Events Settings
router.get('/theme/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getThemeSettings(req.query);
  res.json(result);
}));

router.put('/theme/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateThemeSettings(req.body, req.query);
  res.json(result);
}));

router.get('/events/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getEventsSettings(req.query);
  res.json(result);
}));

router.put('/events/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateEventsSettings(req.body, req.query);
  res.json(result);
}));

router.delete('/clear-user-events/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.clearUserEvents(req.body, req.query);
  res.json(result);
}));

router.delete('/clear-admin-events/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.clearAdminEvents(req.body, req.query);
  res.json(result);
}));

router.put('/add-saved-types/events/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.addSavedTypesForEvents(req.body, req.query);
  res.json(result);
}));

// Sessions & Tokens Settings
router.get('/sessions/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getSessionsSettings(req.query);
  res.json(result);
}));

router.put('/sessions/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateSessionsSettings(req.body, req.query);
  res.json(result);
}));

router.get('/tokens/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getTokensSettings(req.query);
  res.json(result);
}));

router.put('/tokens/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateTokensSettings(req.body, req.query);
  res.json(result);
}));

// Client Policies & User Profile
router.get('/client/policies/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getClientPolicies(req.query);
  res.json(result);
}));

router.put('/client/policies/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createClientPolicies(req.body, req.query);
  res.json(result);
}));

router.get('/user-profile/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserProfileSettings(req.query);
  res.json(result);
}));

router.put('/user-profile/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateUserProfileSettings(req.body, req.query);
  res.json(result);
}));

router.delete('/user-profile/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.deleteUserProfileSettings(req.query);
  res.json(result);
}));

// User Registration Settings
router.get('/user-registration/roles/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserRegistrationRoles(req.query);
  res.json(result);
}));

router.get('/user-registration/groups/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserRegistrationGroups(req.query);
  res.json(result);
}));

router.get('/user-registration/groups/realm/settings/groups-list', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getUserRegistrationGroupsList(req.query);
  res.json(result);
}));

router.put('/user-registration/groups/realm/settings/add-groups', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.addGroupsToUserRegistration(req.body, req.query);
  res.json(result);
}));

router.delete('/user-registration/roles/unassign/realm/settings/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.unassignRoleFromUserRegistration(id, req.query);
  res.json(result);
}));

router.delete('/user-registration/groups/unassign/realm/settings/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.unassignGroupFromUserRegistration(id, req.query);
  res.json(result);
}));

router.get('/assign-roles-list/roles/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAssignRolesList(req.query);
  res.json(result);
}));

router.get('/assign-groups-list/groups/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAssignGroupsList(req.query);
  res.json(result);
}));

router.post('/assign-roles/roles/realm/settings', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.assignRolesToUserRegistration(req.body, req.query);
  res.json(result);
}));

/**
 * Authentication Flows
 */

router.get('/flows/authentication', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAuthenticationFlows(req.query);
  res.json(result);
}));

router.post('/flow/authentication', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createAuthenticationFlow(req.body, req.query);
  res.json(result);
}));

router.delete('/flow/authentication/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteAuthenticationFlowById(id, req.query);
  res.json(result);
}));

router.get('/flow/executions/authentication/:alias', asyncHandler(async (req, res) => {
  const { alias } = req.params;
  const result = await tbiamIntegration.getFlowExecutions(alias, req.query);
  res.json(result);
}));

router.put('/flow/executions/authentication/:flowName', asyncHandler(async (req, res) => {
  const { flowName } = req.params;
  const result = await tbiamIntegration.updateExecution(flowName, req.body, req.query);
  res.json(result);
}));

router.delete('/flow/executions/authentication/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteExecution(id, req.query);
  res.json(result);
}));

router.get('/flow/execution/config/get/authentication/:authenticationConfig', asyncHandler(async (req, res) => {
  const { authenticationConfig } = req.params;
  const result = await tbiamIntegration.getExecutionConfig(authenticationConfig, req.query);
  res.json(result);
}));

router.post('/flow/execution/config/save/authentication/:executionId', asyncHandler(async (req, res) => {
  const { executionId } = req.params;
  const result = await tbiamIntegration.saveExecutionConfig(executionId, req.body, req.query);
  res.json(result);
}));

router.get('/flow/add-step/auth-providers-list/authentication/:alias', asyncHandler(async (req, res) => {
  const { alias } = req.params;
  const result = await tbiamIntegration.getAuthProvidersList(alias, req.query);
  res.json(result);
}));

router.post('/flow/add-step/authentication/:flowName', asyncHandler(async (req, res) => {
  const { flowName } = req.params;
  const result = await tbiamIntegration.addStepToFlow(flowName, req.body, req.query);
  res.json(result);
}));

router.post('/flow/add-subflow/authentication/:flowAlias', asyncHandler(async (req, res) => {
  const { flowAlias } = req.params;
  const result = await tbiamIntegration.addSubflow(flowAlias, req.body, req.query);
  res.json(result);
}));

router.get('/required-actions/authentication', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getRequiredActionsForAuth(req.query);
  res.json(result);
}));

// Copy Authentication Flow
router.post('/flow/copy/authentication/:flowAlias', asyncHandler(async (req, res) => {
  const { flowAlias } = req.params;
  const result = await tbiamIntegration.copyAuthenticationFlow(flowAlias, req.body, req.query);
  res.json(result);
}));

router.put('/required-action/authentication/:aliasName', asyncHandler(async (req, res) => {
  const { aliasName } = req.params;
  const result = await tbiamIntegration.updateRequiredActionForAuth(aliasName, req.body, req.query);
  res.json(result);
}));

router.get('/config/authentication/:providerId', asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  const result = await tbiamIntegration.getAuthenticationConfig(providerId, req.query);
  res.json(result);
}));

router.get('/config-setting/authentication/:providerId', asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  const result = await tbiamIntegration.getConfigSetting(providerId, req.query);
  res.json(result);
}));

router.put('/config-setting/authentication/:providerId', asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  const result = await tbiamIntegration.updateConfigSetting(providerId, req.body, req.query);
  res.json(result);
}));

router.get('/policies/authentication', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getAuthenticationPolicies(req.query);
  res.json(result);
}));

router.put('/policies/authentication', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.updateAuthenticationPolicies(req.body, req.query);
  res.json(result);
}));

/**
 * Identity Providers (IDP)
 */

router.get('/instances/idp', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.getIdpInstances(req.query);
  res.json(result);
}));

router.post('/instance/idp', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createIdpInstance(req.body, req.query);
  res.json(result);
}));

router.delete('/instance/idp/:providerId', asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  const result = await tbiamIntegration.deleteIdpInstance(providerId, req.query);
  res.json(result);
}));

router.get('/single-instance/idp/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getSingleInstanceSettings(id, req.query);
  res.json(result);
}));

router.put('/single-instance/idp/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.updateSingleInstanceSettings(id, req.body, req.query);
  res.json(result);
}));

router.get('/single-instance-mappers-list/idp/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getMappersList(id, req.query);
  res.json(result);
}));

router.get('/single-instance-mapper-types/idp/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getMapperTypes(id, req.query);
  res.json(result);
}));

router.post('/single-instance-mapper/idp/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.createMapper(id, req.body, req.query);
  res.json(result);
}));

router.get('/single-instance-mapper-details/idp/:id/:mapperId', asyncHandler(async (req, res) => {
  const { id, mapperId } = req.params;
  const result = await tbiamIntegration.getMapperDetails(id, mapperId, req.query);
  res.json(result);
}));

router.put('/single-instance-mapper-details/idp/:id/:mapperId', asyncHandler(async (req, res) => {
  const { id, mapperId } = req.params;
  const result = await tbiamIntegration.updateMapperDetails(id, mapperId, req.body, req.query);
  res.json(result);
}));

router.delete('/single-instance-mapper-details/idp/:id/:mapperId', asyncHandler(async (req, res) => {
  const { id, mapperId } = req.params;
  const result = await tbiamIntegration.deleteMapperDetails(id, mapperId, req.query);
  res.json(result);
}));

router.get('/single-instance-admin-events/idp/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getAdminEventsForInstance(id, req.query);
  res.json(result);
}));

router.post('/instance/idp/import-config', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.importConfigForMetadata(req.body, req.query);
  res.json(result);
}));

/**
 * User Federation
 */

router.get('/components/user-federation/:realmName', asyncHandler(async (req, res) => {
  const { realmName } = req.params;
  const result = await tbiamIntegration.getUserFederationComponents(realmName, req.query);
  res.json(result);
}));

router.post('/single-component/user-federation', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createSingleComponent(req.body, req.query);
  res.json(result);
}));

router.delete('/single-component/user-federation/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteSingleComponent(id, req.query);
  res.json(result);
}));

router.get('/single-component/user-federation/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getSingleComponent(id, req.query);
  res.json(result);
}));

router.put('/single-component/user-federation/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.updateSingleComponent(id, req.body, req.query);
  res.json(result);
}));

router.get('/single-component-mappers/user-federation/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getComponentMappers(id, req.query);
  res.json(result);
}));

router.get('/single-component-mapper-options/user-federation/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.getMapperOptions(id, req.query);
  res.json(result);
}));

router.post('/single-component-mapper/user-federation', asyncHandler(async (req, res) => {
  const result = await tbiamIntegration.createComponentMapper(req.body, req.query);
  res.json(result);
}));

router.delete('/single-component-mapper/user-federation/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await tbiamIntegration.deleteComponentMapper(id, req.query);
  res.json(result);
}));

module.exports = router;
