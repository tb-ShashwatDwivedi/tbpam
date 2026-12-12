import express from "express";
const router = express.Router();
import { controller } from "../controllers/controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { authenticateIam } from "../middlewares/authenticateIam.js";
import { requirePamPermission } from "../middlewares/pamPermission.js";
import { rejectIfSftpScanGateDisabled } from "../middlewares/sftpScanGateFeature.js";
import { apiKeyAuth } from "../middlewares/apiKeyAuth.js";
import { notificationController } from "../controllers/notificationController.js";
import { itsmController } from "../controllers/itsmController.js";
import { assetRequestController } from "../controllers/assetRequestController.js";
import { startItsmScheduler } from "../services/itsmService.js";
import { startReportScheduler } from "../services/service.js";
import { registerSwaggerRoutes } from "../swagger/router.js";
import { commandRequestController } from "../controllers/commandRequestController.js";
import { adConfigurationController } from "../controllers/adConfigurationController.js";
import { scannerController } from "../controllers/scannerController.js";
import { permissionController } from "../controllers/permissionController.js";
import { proxyIam, requireIamProxyPermission } from "../controllers/iamProxyController.js";
import { listIamMetaActions, listIamMetaProducts } from "../controllers/iamMetaController.js";
import { syslogConfigurationController } from "../controllers/syslogConfigurationController.js";
import { syncSyslogOnStartup } from "../services/syslogConfigurationService.js";
import { startCommandLogSyncOnStartup } from "../services/commandLogService.js";
import { startSandboxScanScheduler } from "../services/sandboxScanScheduler.js";
import { analyticsController } from "../controllers/analytics.controller.js";
import { startAnalyticsScheduler } from "../services/analytics.service.js";
import { startHostAuthIngestion, ingestHostAuthHttp } from "../hostAuth/index.js";
import { startDirectAccessModule } from "../directAccess/index.js";
import { directAccessController } from "../controllers/directAccessController.js";
import { createRouter as createVaultBrokerRouter } from "../vault/vaultBroker.js";
// Start ITSM permission scheduler on boot
startItsmScheduler();
startReportScheduler();
// Start privileged-session anomaly detection scheduler on boot
startAnalyticsScheduler();
// Start Linux rsyslog / host auth ingestion pipeline
startHostAuthIngestion();
startDirectAccessModule();
syncSyslogOnStartup();
startCommandLogSyncOnStartup();
startSandboxScanScheduler();

registerSwaggerRoutes(router);
router.get("/health",(req,res)=>{return res.status(200).json({status:200,message:"Data fetched successfully",data:{
"username":"Techbridge",
"DeathDate":"Today"
}})})

// public routes
router.get("/getAuthToken", controller.getAuthToken);
router.get("/resolve-core-url", controller.resolveCoreUrl);
router.get("/cores", controller.listCores);
router.get('/chart_data', controller.getChartData);
router.get("/account-discovery/stream", controller.streamAccountDiscovery);
router.get("/current_Assets", controller.currentAssets)

// service-to-service routes
router.delete("/users/by-username", controller.deleteUserByUsername);
router.post("/users/cyb-update",  controller.updateCybersioUserByUsername);
router.post("/users/create", controller.createUserWithAdminToken);

//login logs routes
// router.delete("/login-logs/:id", controller.deleteLoginLog);

// API-key protected log APIs
router.get("/api-logs/login", apiKeyAuth, controller.getApiKeyLoginLogs);
router.get("/api-logs/admin-events", apiKeyAuth, controller.getApiKeyAdminEventLogs);
router.get("/api-logs/session-history", apiKeyAuth, controller.getApiKeySessionHistoryLogs);
router.get("/api-logs/hsm-events", apiKeyAuth, controller.getApiKeyHsmEventLogs);
router.post("/ingest/host-auth", apiKeyAuth, ingestHostAuthHttp);
router.post(
  "/file-scan-events/audit",
  apiKeyAuth,
  scannerController.auditTransfer,
);
router.patch(
  "/file-scan-events/:id/outcome",
  apiKeyAuth,
  scannerController.updateFileScanEventOutcome,
);
router.get(
  "/file-scan-events/:id/status",
  apiKeyAuth,
  scannerController.getFileScanEventStatus,
);

// Linux vault broker (API-key auth, same handlers as origin /linux-creds)
router.use(createVaultBrokerRouter());

// PAM Session Gateway (CyberSIO IAM JWT — no Guacamole pam_token)
router.post(
    '/pam/sessions',
    authenticateIam,
    requirePamPermission('tbpam.workbench_assets.read'),
    controller.createPamLaunchSession,
);

// Service-to-service: create user uses TBPAM_CORE_API_ADMIN_* env token internally



// protected routes
router.use(authenticate);

router.get("/login-logs", controller.getLoginLogs);
router.get("/login-logs-stats", controller.getLoginLogsStats);
router.get("/login-logs-by-interval", controller.getLoginLogsByInterval);

router.delete("/logout", controller.logout)
router.get("/activeConnections", controller.activeConnections);
router.patch("/kill-connection", controller.killConnection)
router.get("/historyConnections", controller.historyConnections);

router.get("/login-logs-dashboard", controller.getLoginLogsDashboard)
router.get("/dashboard-kpi", controller.dashboardKpi)
router.get("/pam-kpis", controller.pamKpis)
router.get("/pam-kpi-graphs", controller.pamKpiGraphs)
router.get("/dashboard-cards", controller.dashboardCards)
router.get("/dashboard/login-attempts-weekly", controller.getLoginAttemptsWeekly)
router.get("/dashboard/connection-trends-by-protocol", controller.getConnectionTrendsByProtocol)

router.get("/workbench/assets", controller.workbenchAssets);
router.get("/tree", controller.tree);

//users route
router.get("/users", controller.users);
router.post("/users", controller.createUser);
router.put("/users/:id", controller.updateUser);
router.get("/users/:id", controller.getUser);
router.get("/users/:id/permissions", controller.getUserPermissions);
router.patch("/users/:id/permissions", controller.patchUserSystemPermissions);
router.get("/users/:id/effective-permissions", controller.getUserEffectivePermissions);
router.post("/core-permissions/sync", controller.syncIamUsersToCore);
router.delete("/users/:id", controller.deleteUser);

// Permission catalog — read-only. The catalog is seeded from the CyberSIO
// identity service on every backend restart (services/permissionCatalogService.js).
router.get("/permissions", permissionController.listPermissions);

// IAM meta for role/profile forms — served locally (no cybersio.permission.read on the peer).
router.get('/permissions/meta/products', ...listIamMetaProducts);
router.get('/permissions/meta/actions', ...listIamMetaActions);

// Identity roles/profiles (+ assignment helpers) on /v1/tbpam/* — proxy to CyberSIO /v2/api/*.
const iamProxyStack = [requireIamProxyPermission, proxyIam];
router.use('/roles', iamProxyStack);
router.use('/profiles', iamProxyStack);
router.use('/identity-permissions', iamProxyStack);
router.use('/identity-users', iamProxyStack);

router.get("/groups", controller.groups);
router.post("/groups", controller.createGroup);
router.put('/groups/:id', controller.updateGroup);
router.patch('/groups/permissions/:id', controller.groupPermission);
router.patch('/groups/userGroups/:id', controller.groupUserGroup)
router.patch('/groups/memberUsers/:id', controller.memberUsers);
router.patch('/groups/memberUserGroups/:id', controller.memberUserGroups);
router.get("/groups/:id", controller.groupsDetail)
router.delete("/groups/:id", controller.deleteGroup)

//Guacamole Assets 

router.get("/connections", controller.connections);
router.post("/connections", requirePamPermission('tbpam.assets.create'), controller.createConnection);
router.put("/connections/:id", requirePamPermission('tbpam.assets.update'), controller.updateConnection);
router.get("/connections/:id", requirePamPermission(['tbpam.assets.read', 'tbpam.assets.update']), controller.getConnection);
router.delete("/connections/:id", requirePamPermission('tbpam.assets.delete'), controller.deleteConnection);
router.post("/connnectionGroups", requirePamPermission('tbpam.assets.create'), controller.createConnectionGroup);

router.get("/connection/vault/:id", controller.getConnectionVault);

// Asset Permission
router.patch("/users/permission/:id", controller.assignConnectionToUser);
router.patch("/users/groups/:id", controller.assignConnectionToGroup);

// Sharing Profiles routes
router.post("/sharing-profiles", controller.createSharingProfile);
router.get("/sharing-sprofiles", controller.getSharingProfiles);
router.get("/sharing-profiles/:id", controller.getSharingProfile);
router.put("/sharing-profiles/:id", controller.updateSharingProfile);
router.delete("/sharing-profiles/:id", controller.deleteSharingProfile);

// Live Monitoring Key routes
router.get("/get-connection-info", controller.getConnectionInfo);
router.post("/generate-monitoring-key", controller.generateAndStoreMonitoringKey);
router.get("/monitoring-key/:sessionId", controller.getStoredMonitoringKey);
router.post("/cleanup-monitoring-keys", controller.cleanupExpiredMonitoringKeys);
router.get("/test-monit", controller.test);



//vault routes 
router.get("/vault/get-dashboard-data", controller.getDashboardData);
router.get("/vault/hsm-dashboard-metrics", controller.getHsmDashboardMetrics);
router.get("/vault/total-managed-credentials", controller.getTotalManagedCredentials);
router.get("/vault/rotation-today", controller.getRotationToday);
router.get("/vault/escrow-entries", controller.getEscrowEntries);
router.get("/vault/break-glass-readiness", controller.getBreakGlassReadiness);
router.get("/vault/ha-status", controller.getHaStatus);
router.get("/vault/health-status", controller.getHealthStatus);

router.get("/vault/secret-engine", controller.getSecretEngine);
router.post("/vault/secret-engine/:path", controller.createSecretEngine);
router.delete("/vault/secret-engine/:path", controller.deleteSecretEngine);
router.get("/vault/authentication-method", controller.getAuthenticationMethod);
router.get("/vault/acl-policies", controller.getAclPolicies);
router.get("/vault/acl-policies/:policyName", controller.getAclPolicy);
router.post("/vault/acl-policies/:policyName", controller.createAclPolicy);
router.delete("/vault/acl-policies/:policyName", controller.deleteAclPolicy);
router.post("/vault/authentication-method/:path", controller.enableAuthMethod);
router.delete("/vault/authentication-method/:path", controller.disableAuthMethod);
router.post("/vault/authentication-method/:path/tune", controller.tuneAuthMethod);
// router.get("/vault/keys/:secret", controller.getSecretMetadataKeys);
// router.get("/vault/keys/:secret/:path", controller.getSecretMetadataKeys);
// router.get("/vault/keys/:secret/:path/:secretPath", controller.getSecretMetadataKeys);

// Combined Vault APIs - Get both metadata and data
router.get("/vault/combined/:secret/:path", controller.getCombinedSecretByPath);
router.get("/vault/combined/:secret/:path/:secretPath", controller.getCombinedSecretBySecretPath);

// Vault Secret Metadata routes
router.get("/vault/:secret", controller.listSecretsRoot);
router.get("/vault/:secret/:path", controller.listSecretsRoot);
// router.get("/vault/:secret/:path", controller.listSecretsByPath);
router.get("/vault/:secret/:path/:secretPath", controller.getSecretMetadata);
router.post("/vault/:secret/:path", controller.createSecret);
router.delete("/vault/:secret/:path", controller.deleteSecretMetadata);

// Syslog routes
router.post("/syslog/configure", syslogConfigurationController.configureSyslog);
router.get("/syslog/configuration", syslogConfigurationController.getSyslogConfiguration);
router.delete("/syslog/configuration", syslogConfigurationController.deleteSyslogConfiguration);

// AD Configuration routes
router.post("/ad-configuration", adConfigurationController.createAdConfiguration);
router.get("/ad-configuration", adConfigurationController.getAdConfigurations);
router.get("/ad-configuration/:id", adConfigurationController.getAdConfigurationById);
router.put("/ad-configuration/:id", adConfigurationController.updateAdConfiguration);
router.delete("/ad-configuration/:id", adConfigurationController.deleteAdConfiguration);

// Antimalware scanner configuration (Guacamole SFTP scan API is mounted in index.js)
router.get("/scanners", scannerController.listScanners);
router.post("/scanners", scannerController.createScanner);
router.post("/scanners/check-endpoint", scannerController.checkEndpointHealth);
router.get("/scanners/:id", scannerController.getScannerById);
router.put("/scanners/:id", scannerController.updateScanner);
router.delete("/scanners/:id", scannerController.deleteScanner);
router.post("/scanners/:id/health-check", scannerController.checkScannerHealth);
router.get("/file-scan-events", scannerController.listFileScanEvents);
router.get("/file-scan-events/stats", scannerController.getFileScanEventStats);
router.get("/file-scan-events/export", scannerController.exportFileScanEvents);
router.get("/file-scan-events/review", scannerController.listPendingFileReviews);
router.patch("/file-scan-events/:id/review", scannerController.reviewFileScanEvent);

// Direct Access / PAM Bypass (agentless collector — separate from login audit logs)
router.get("/direct-access/summary", directAccessController.getSummary);
router.get("/direct-access/config", directAccessController.getConfig);
router.get("/direct-access/findings", directAccessController.listFindings);
router.patch("/direct-access/findings/:id", directAccessController.patchFinding);
router.get("/direct-access/targets", directAccessController.listTargets);
router.get("/direct-access/ssh-assets", directAccessController.listSshAssets);
router.get("/direct-access/rdp-assets", directAccessController.listRdpAssets);
router.patch("/direct-access/targets/:connectionId", directAccessController.patchTarget);
router.get("/direct-access/runs", directAccessController.listRuns);
router.get("/direct-access/events", directAccessController.listEvents);
router.get("/direct-access/events/:id", directAccessController.getEvent);
router.post("/direct-access/events/reprocess-correlation", directAccessController.reprocessCorrelation);
router.post("/direct-access/run", directAccessController.triggerRun);
router.post("/direct-access/targets/:connectionId/collect", directAccessController.collectTarget);

// Command Monitoring routes
router.get("/command-monitoring/get-data", controller.getCommandMonitoringData);

//get ACL dashbord data
router.get("/command-acl-dashboard-data", controller.getCommandAclDashboardData);

// Command Groups routes
router.get("/command-groups", controller.getCommandGroups);
router.get("/command-groups/:id", controller.getCommandGroup);
router.post("/command-groups", controller.createCommandGroup);
router.put("/command-groups/:id", controller.updateCommandGroup);
router.delete("/command-groups/:id", controller.deleteCommandGroup);

// ACL Policy routes (Database-based policies)
router.get("/acl-policies", controller.getCommandAclPolicies);
router.get("/acl-policies/:id", controller.getCommandAclPolicy);
router.post("/acl-policies", controller.createCommandAclPolicy);
router.put("/acl-policies/:id", controller.updateCommandAclPolicy);
router.delete("/acl-policies/:id", controller.deleteCommandAclPolicy);

// Command Logs routes
router.post("/command-logs/sync", controller.syncCommandLogs);
router.get("/command-logs/export", controller.exportCommandLogs);
router.get("/command-logs/users", controller.getCommandLogUsers);
router.get("/command-logs", controller.getCommandLogs);
router.get("/threat/logs",controller.getThreatLogs)
router.get("/threat/logs/export",controller.exportThreatLogs)

// SFTP File Transfer Logs routes
router.get("/sftp-file-logs", controller.getSftpFileLogs);
router.get("/sftp-file-logs/stats", controller.getSftpFileLogStats); 

//AUTH MODE SWITCHING 
router.post("/auth-mode-switching", controller.authModeSwitching);
router.get("/auth-mode-switching", controller.getAuthModeSwitching);

// EXPORT API COLLECTION
router.get("/command-monitoring-export", controller.getCommandMonitoringByInterval);
router.get("/history-connections-export", controller.historyConnectionsExport);
router.get("/sftp-export",controller.sftpExport)

// Notification routes
router.get("/notifications/email-setup", notificationController.getEmailProvider);
router.post("/notifications/email-setup", notificationController.setupEmailProvider);
router.post("/notifications/sms-setup", notificationController.setupSmsProvider);
router.get("/notifications/settings", notificationController.getSettings);
router.get("/notifications/events/:event_type", notificationController.getEvents);
router.post("/notifications/rules", notificationController.createRule);
router.get("/notifications/rules", notificationController.getRules);
router.put("/notifications/rules/:id", notificationController.updateRule);
router.delete("/notifications/rules/:id", notificationController.deleteRule);
router.post("/notifications/test", notificationController.testNotification);

// IP Reputation routes
router.get("/ip-reputation", controller.getIpReputations);
router.post("/ip-reputation", controller.createIpReputation);
router.get("/ip-reputation/:id", controller.getIpReputation);
router.put("/ip-reputation/:id", controller.updateIpReputation);
router.delete("/ip-reputation/:id", controller.deleteIpReputation);


// Account Discovery: targets are resolved server-side (Guacamole connection_name → hostname param).
// Query/body: request_type or type = account_discovery | all (all IPs), or asset_name for a single asset.
router.post("/account-discovery/run", controller.runAccountDiscovery);
router.get("/account-discovery/accounts", controller.getDiscoveredAccounts);
router.post("/account-discovery/execution-history", controller.storeAccountDiscoveryExecutionHistory);
router.get("/account-discovery/execution-history", controller.getAccountDiscoveryExecutionHistory);
router.get("/account-discovery/execution-history/:id", controller.getAccountDiscoveryExecutionHistoryById);

// Reports routes
router.post("/reports/generate", controller.generateReport);
router.get("/reports/history", controller.getReportHistory);
router.get("/reports/stats", controller.getReportStats);
router.get("/reports/schedules", controller.getReportSchedules);
router.post("/reports/schedules", controller.createReportSchedule);
router.put("/reports/schedules/:id", controller.updateReportSchedule);
router.delete("/reports/schedules/:id", controller.deleteReportSchedule);
router.patch("/reports/schedules/:id/toggle", controller.toggleReportScheduleStatus);

// Jira routes
// router.get("/jira/verify/:issueKey", controller.verifyJiraTicket);

// Asset access request routes
router.post("/asset-requests", assetRequestController.createRequest);
router.get("/asset-requests/mine", assetRequestController.getMyRequests);
router.get("/asset-requests/logs", assetRequestController.getWorkflowLogs);
router.get("/asset-requests/stats", assetRequestController.getRequestStats);
router.get("/asset-requests/access/check", assetRequestController.checkAssetAccess);
router.get("/asset-requests/assets", assetRequestController.listAvailableAssets);
router.get("/asset-requests", assetRequestController.getAllRequests);
router.patch("/asset-requests/:id/status", assetRequestController.changeRequestStatus);
router.get("/asset-requests/:id", assetRequestController.getRequest);
router.put("/asset-requests/:id", assetRequestController.updateRequest);
router.delete("/asset-requests/:id", assetRequestController.deleteRequest);

// Command access request routes
router.get("/command-requests/restriction/check", commandRequestController.checkCommandRestriction);
router.post("/command-requests", commandRequestController.createRequest);
router.put("/edit/command-requests/:id", commandRequestController.editRequest);
router.get("/my-command-requests",commandRequestController.getMyRequests);
router.get("/command/all-requests",commandRequestController.getAllRequests);
router.delete("/command-requests/:id", commandRequestController.deleteRequest);
router.patch("/command-requests/:id/status", commandRequestController.changeRequestStatus);

// ITSM Ticket Permission routes
router.post("/itsm/tickets", itsmController.createTicket);
router.get("/itsm/tickets", itsmController.getTickets);
router.get("/itsm/tickets/:id", itsmController.getTicket);
router.delete("/itsm/tickets/:id", itsmController.cancelTicket);

// Script Manager
router.post("/script/create",controller.createScript);
router.put("/script/update/:id",controller.updateScript);
router.post("/script/run/:id",controller.scriptExecution);
router.delete("/script/delete/:id",controller.scriptDelete);
router.get("/script/history",controller.getScriptHistory);
router.get("/script",controller.getScript);
router.get("/script/dashboard",controller.scriptDashboard);

// Password Policies
router.put("/password/save",controller.saveScript)
router.get("/password",controller.getPasswordPolicy)

// ── Privileged Session Anomaly Detection ─────────────────────────────────────
// Dashboard overview (FR-DASH-01/02)
router.get("/security/dashboard/overview", analyticsController.overview);

// Privileged users (FR-USER-01/02/03) — projected over Guacamole + user_profiles
router.get("/security/users", analyticsController.listUsers);
router.get("/security/users/stats", analyticsController.userStats);
router.get("/security/users/:id", analyticsController.getUser);
router.get("/security/users/:id/access", analyticsController.listAccessForUser);
router.patch("/security/users/:id", analyticsController.updateUser);
router.patch("/security/users/:id/status", analyticsController.setUserStatus);

// Target servers (FR-SRV-01/02) — projected over guacamole_connection + server_profiles
router.get("/security/servers", analyticsController.listServers);
router.get("/security/servers/:id", analyticsController.getServer);
router.patch("/security/servers/:id", analyticsController.updateServer);

// Access matrix (FR-ACC-01) — projected over guacamole_connection_permission
router.get("/security/access", analyticsController.listAccess);

// Sessions (FR-SES-04/05/06) — projected over guacamole_connection_history + session_metrics
router.get("/security/sessions", analyticsController.listSessions);
router.get("/security/sessions/active", analyticsController.listActiveSessions);
router.get("/security/sessions/stats", analyticsController.sessionStats);
router.get("/security/sessions/:id", analyticsController.getSession);
router.post("/security/sessions/:id/reconnect", analyticsController.reconnectSession);

// Anomalies triage (FR-TRI-01..04, FR-ANOM-01)
router.get("/security/anomalies", analyticsController.listAnomalies);
router.get("/security/anomalies/stats", analyticsController.anomalyStats);
router.get("/security/anomalies/export", analyticsController.exportAnomalies);
router.post("/security/anomalies/evaluate", analyticsController.evaluateAnomalies);
router.get("/security/anomalies/:id", analyticsController.getAnomaly);
router.patch("/security/anomalies/:id", analyticsController.updateAnomaly);
router.post("/security/anomalies/:id/actions", analyticsController.anomalyAction);

// Anomaly configuration (FR-CFG-01/02/03) — :type is the config primary key
router.get("/security/anomaly-config", analyticsController.listAnomalyConfig);
router.patch("/security/anomaly-config/:type", analyticsController.updateAnomalyConfig);
router.post("/security/anomaly-config/:type/reset", analyticsController.resetAnomalyConfig);
router.get("/security/anomaly-config/:type", analyticsController.getAnomalyConfig);

export default router;