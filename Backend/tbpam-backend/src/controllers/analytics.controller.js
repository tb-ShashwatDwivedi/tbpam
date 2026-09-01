import { analyticsService } from '../services/analytics.service.js';

/**
 * Analytics controller — Privileged Session Anomaly Detection.
 * Thin HTTP layer over analyticsService (dashboard, users, servers, access,
 * sessions, anomalies, anomaly config, detection engine).
 */
export const analyticsController = {};

const send = (res, response) => res.status(response.status || 200).json(response);
const fail = (res, error) => res.status(500).json({ status: 500, success: false, message: error.message });

// ── Dashboard ────────────────────────────────────────────────────────────────
analyticsController.overview = async (req, res) => {
    try { send(res, await analyticsService.overview()); } catch (e) { fail(res, e); }
};

// ── Privileged Users ─────────────────────────────────────────────────────────
analyticsController.listUsers = async (req, res) => {
    try {
        const { page, limit, search, status, role } = req.query;
        send(res, await analyticsService.listUsers({ page, limit, search, status, role }));
    } catch (e) { fail(res, e); }
};
analyticsController.getUser = async (req, res) => {
    try { send(res, await analyticsService.getUser(req.params.id, req.pam_auth_token)); } catch (e) { fail(res, e); }
};
analyticsController.updateUser = async (req, res) => {
    try { send(res, await analyticsService.updateUserProfile(req.params.id, req.body || {})); } catch (e) { fail(res, e); }
};
analyticsController.setUserStatus = async (req, res) => {
    try { send(res, await analyticsService.setUserStatus(req.params.id, req.body?.status)); } catch (e) { fail(res, e); }
};
analyticsController.userStats = async (req, res) => {
    try { send(res, await analyticsService.userStats()); } catch (e) { fail(res, e); }
};

// ── Target Servers ───────────────────────────────────────────────────────────
analyticsController.listServers = async (req, res) => {
    try {
        const { page, limit, search, environment, criticality } = req.query;
        send(res, await analyticsService.listServers({ page, limit, search, environment, criticality }));
    } catch (e) { fail(res, e); }
};
analyticsController.getServer = async (req, res) => {
    try { send(res, await analyticsService.getServer(req.params.id)); } catch (e) { fail(res, e); }
};
analyticsController.updateServer = async (req, res) => {
    try { send(res, await analyticsService.updateServerProfile(req.params.id, req.body || {})); } catch (e) { fail(res, e); }
};

// ── Access ───────────────────────────────────────────────────────────────────
analyticsController.listAccess = async (req, res) => {
    try {
        const { page, limit, search } = req.query;
        send(res, await analyticsService.listAccess({ page, limit, search }));
    } catch (e) { fail(res, e); }
};
analyticsController.listAccessForUser = async (req, res) => {
    try { send(res, await analyticsService.listAccessForUser(req.params.id)); } catch (e) { fail(res, e); }
};

// ── Sessions ─────────────────────────────────────────────────────────────────
analyticsController.listSessions = async (req, res) => {
    try {
        const { page, limit, status, user_id, server_id, protocol, from, to, search } = req.query;
        send(res, await analyticsService.listSessions({
            page, limit, status, user_id, server_id, protocol, from, to, search,
            token: req.pam_auth_token,
        }));
    } catch (e) { fail(res, e); }
};
analyticsController.listActiveSessions = async (req, res) => {
    try { send(res, await analyticsService.listActiveSessions(req.pam_auth_token)); } catch (e) { fail(res, e); }
};
analyticsController.sessionStats = async (req, res) => {
    try { send(res, await analyticsService.sessionStats()); } catch (e) { fail(res, e); }
};
analyticsController.getSession = async (req, res) => {
    try { send(res, await analyticsService.getSession(req.params.id, req.pam_auth_token)); } catch (e) { fail(res, e); }
};
analyticsController.reconnectSession = async (req, res) => {
    try { send(res, await analyticsService.recordReconnect(req.params.id)); } catch (e) { fail(res, e); }
};

// ── Anomalies ────────────────────────────────────────────────────────────────
analyticsController.listAnomalies = async (req, res) => {
    try {
        const { page, limit, status, severity, type, user_id, from, to, interval, search, sort, order } = req.query;
        send(res, await analyticsService.listAnomalies({ page, limit, status, severity, type, user_id, from, to, interval, search, sort, order }));
    } catch (e) { fail(res, e); }
};
analyticsController.getAnomaly = async (req, res) => {
    try { send(res, await analyticsService.getAnomaly(req.params.id)); } catch (e) { fail(res, e); }
};
analyticsController.updateAnomaly = async (req, res) => {
    try { send(res, await analyticsService.updateAnomalyStatus(req.params.id, req.body?.status)); } catch (e) { fail(res, e); }
};
analyticsController.anomalyAction = async (req, res) => {
    try { send(res, await analyticsService.takeAnomalyAction(req.params.id)); } catch (e) { fail(res, e); }
};
analyticsController.anomalyStats = async (req, res) => {
    try {
        const { interval } = req.query;
        send(res, await analyticsService.anomalyStats({ interval }));
    } catch (e) { fail(res, e); }
};
analyticsController.exportAnomalies = async (req, res) => {
    try {
        const { interval, status, severity, type, search } = req.query;
        send(res, await analyticsService.exportAnomalies({ interval, status, severity, type, search }));
    } catch (e) { fail(res, e); }
};
analyticsController.evaluateAnomalies = async (req, res) => {
    try { send(res, await analyticsService.runDetection()); } catch (e) { fail(res, e); }
};

// ── Anomaly Config ───────────────────────────────────────────────────────────
analyticsController.listAnomalyConfig = async (req, res) => {
    try { send(res, await analyticsService.listConfig()); } catch (e) { fail(res, e); }
};
analyticsController.getAnomalyConfig = async (req, res) => {
    try { send(res, await analyticsService.getConfig(req.params.type)); } catch (e) { fail(res, e); }
};
analyticsController.updateAnomalyConfig = async (req, res) => {
    try { send(res, await analyticsService.updateConfig(req.params.type, req.body || {})); } catch (e) { fail(res, e); }
};
analyticsController.resetAnomalyConfig = async (req, res) => {
    try { send(res, await analyticsService.resetConfig(req.params.type)); } catch (e) { fail(res, e); }
};
