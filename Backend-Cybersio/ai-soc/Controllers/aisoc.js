const aisocService = require('../Service/aisoc');
const drilldownService = require('../Service/drilldown');
const { parsePagination } = require('../Utils/pagination');
const logger = console;
const aisocController = {};

function getDateRange(req) {
    const { date_from, date_to } = req.query;
    return { date_from, date_to };
}

function sendSuccess(res, payload) {
    if (payload && Object.prototype.hasOwnProperty.call(payload, 'pagination')) {
        return res.status(200).json({
            success: true,
            data: payload.data,
            pagination: payload.pagination
        });
    }
    return res.status(200).json({ success: true, data: payload });
}

aisocController.AverageRarityScore = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const averageRarityScore = await aisocService.AverageRarityScore(date_from, date_to);
        sendSuccess(res, averageRarityScore);
    } catch (error) {
        logger.error('Error in aisocController.AverageRarityScore:', error);
        res.status(500).json({ success: false, message: 'Failed to get average rarity score', error });
    }
};

aisocController.RareEventsCount = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const rareEventsCount = await aisocService.RareEventsCount(date_from, date_to);
        sendSuccess(res, rareEventsCount);
    } catch (error) {
        logger.error('Error in aisocController.RareEventsCount:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare events count', error });
    }
};

aisocController.ExtremelyRareEvents = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const extremelyRareEvents = await aisocService.ExtremelyRareEvents(
            date_from,
            date_to,
            pagination
        );
        sendSuccess(res, extremelyRareEvents);
    } catch (error) {
        logger.error('Error in aisocController.ExtremelyRareEvents:', error);
        res.status(500).json({ success: false, message: 'Failed to get extremely rare events', error });
    }
};

aisocController.RareUsers = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const rareUsers = await aisocService.RareUsers(date_from, date_to, pagination);
        sendSuccess(res, rareUsers);
    } catch (error) {
        logger.error('Error in aisocController.RareUsers:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare users', error });
    }
};

aisocController.RareHosts = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const rareHosts = await aisocService.RareHosts(date_from, date_to, pagination);
        sendSuccess(res, rareHosts);
    } catch (error) {
        logger.error('Error in aisocController.RareHosts:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare hosts', error });
    }
};

aisocController.RareProcesses = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const rareProcesses = await aisocService.RareProcesses(date_from, date_to, pagination);
        sendSuccess(res, rareProcesses);
    } catch (error) {
        logger.error('Error in aisocController.RareProcesses:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare processes', error });
    }
};

aisocController.RareIPs = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const rareIPs = await aisocService.RareIPs(date_from, date_to, pagination);
        sendSuccess(res, rareIPs);
    } catch (error) {
        logger.error('Error in aisocController.RareIPs:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare IPs', error });
    }
};

aisocController.HostBaselines = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const hostBaselines = await aisocService.HostBaselines(date_from, date_to);
        sendSuccess(res, hostBaselines);
    } catch (error) {
        logger.error('Error in aisocController.HostBaselines:', error);
        res.status(500).json({ success: false, message: 'Failed to get host baselines', error });
    }
};

aisocController.IPBaselines = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const ipBaselines = await aisocService.IPBaselines(date_from, date_to);
        sendSuccess(res, ipBaselines);
    } catch (error) {
        logger.error('Error in aisocController.IPBaselines:', error);
        res.status(500).json({ success: false, message: 'Failed to get ip baselines', error });
    }
};

aisocController.ProcessBaselines = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const processBaselines = await aisocService.ProcessBaselines(date_from, date_to);
        sendSuccess(res, processBaselines);
    } catch (error) {
        logger.error('Error in aisocController.ProcessBaselines:', error);
        res.status(500).json({ success: false, message: 'Failed to get process baselines', error });
    }
};

aisocController.TotalAnomaliesDetected = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const totalAnomaliesDetected = await aisocService.TotalAnomaliesDetected(date_from, date_to);
        sendSuccess(res, totalAnomaliesDetected);
    } catch (error) {
        logger.error('Error in aisocController.TotalAnomaliesDetected:', error);
        res.status(500).json({ success: false, message: 'Failed to get total anomalies detected', error });
    }
};

aisocController.AverageAnomalyScore = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const averageAnomalyScore = await aisocService.AverageAnomalyScore(date_from, date_to);
        sendSuccess(res, averageAnomalyScore);
    } catch (error) {
        logger.error('Error in aisocController.AverageAnomalyScore:', error);
        res.status(500).json({ success: false, message: 'Failed to get average anomaly score', error });
    }
};

aisocController.HighConfidenceAnomalies = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const highConfidenceAnomalies = await aisocService.HighConfidenceAnomalies(date_from, date_to);
        sendSuccess(res, highConfidenceAnomalies);
    } catch (error) {
        logger.error('Error in aisocController.HighConfidenceAnomalies:', error);
        res.status(500).json({ success: false, message: 'Failed to get high confidence anomalies', error });
    }
};

aisocController.TopAnomalousUsers = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const topAnomalousUsers = await aisocService.TopAnomalousUsers(
            date_from,
            date_to,
            pagination
        );
        sendSuccess(res, topAnomalousUsers);
    } catch (error) {
        logger.error('Error in aisocController.TopAnomalousUsers:', error);
        res.status(500).json({ success: false, message: 'Failed to get top anomalous users', error });
    }
};

aisocController.TopAnomalousHosts = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const topAnomalousHosts = await aisocService.TopAnomalousHosts(
            date_from,
            date_to,
            pagination
        );
        sendSuccess(res, topAnomalousHosts);
    } catch (error) {
        logger.error('Error in aisocController.TopAnomalousHosts:', error);
        res.status(500).json({ success: false, message: 'Failed to get top anomalous hosts', error });
    }
};

aisocController.TopAnomalousProcesses = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const topAnomalousProcesses = await aisocService.TopAnomalousProcesses(
            date_from,
            date_to,
            pagination
        );
        sendSuccess(res, topAnomalousProcesses);
    } catch (error) {
        logger.error('Error in aisocController.TopAnomalousProcesses:', error);
        res.status(500).json({ success: false, message: 'Failed to get top anomalous processes', error });
    }
};

aisocController.RiskDistribution = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const riskDistribution = await aisocService.RiskDistribution(date_from, date_to);
        sendSuccess(res, riskDistribution);
    } catch (error) {
        logger.error('Error in aisocController.RiskDistribution:', error);
        res.status(500).json({ success: false, message: 'Failed to get risk distribution', error });
    }
};

aisocController.TopRiskUsers = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const topRiskUsers = await aisocService.TopRiskUsers(date_from, date_to, pagination);
        sendSuccess(res, topRiskUsers);
    } catch (error) {
        logger.error('Error in aisocController.TopRiskUsers:', error);
        res.status(500).json({ success: false, message: 'Failed to get top risk users', error });
    }
};

aisocController.TopRiskHosts = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const topRiskHosts = await aisocService.TopRiskHosts(date_from, date_to, pagination);
        sendSuccess(res, topRiskHosts);
    } catch (error) {
        logger.error('Error in aisocController.TopRiskHosts:', error);
        res.status(500).json({ success: false, message: 'Failed to get top risk hosts', error });
    }
};

aisocController.TopRiskProcesses = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const topRiskProcesses = await aisocService.TopRiskProcesses(
            date_from,
            date_to,
            pagination
        );
        sendSuccess(res, topRiskProcesses);
    } catch (error) {
        logger.error('Error in aisocController.TopRiskProcesses:', error);
        res.status(500).json({ success: false, message: 'Failed to get top risk processes', error });
    }
};

aisocController.TopRiskEntities = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const topRiskEntities = await aisocService.TopRiskEntities(
            date_from,
            date_to,
            pagination
        );
        sendSuccess(res, topRiskEntities);
    } catch (error) {
        logger.error('Error in aisocController.TopRiskEntities:', error);
        res.status(500).json({ success: false, message: 'Failed to get top risk entities', error });
    }
};

aisocController.DetectorPerformance = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const detectorPerformance = await aisocService.DetectorPerformance(date_from, date_to);
        sendSuccess(res, detectorPerformance);
    } catch (error) {
        logger.error('Error in aisocController.DetectorPerformance:', error);
        res.status(500).json({ success: false, message: 'Failed to get detector performance', error });
    }
};

aisocController.DetectorCoverage = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const detectorCoverage = await aisocService.DetectorCoverage(date_from, date_to);
        sendSuccess(res, detectorCoverage);
    } catch (error) {
        logger.error('Error in aisocController.DetectorCoverage:', error);
        res.status(500).json({ success: false, message: 'Failed to get detector coverage', error });
    }
};

aisocController.AICconfidenceScore = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const aICconfidenceScore = await aisocService.AICconfidenceScore(date_from, date_to);
        sendSuccess(res, aICconfidenceScore);
    } catch (error) {
        logger.error('Error in aisocController.AICconfidenceScore:', error);
        res.status(500).json({ success: false, message: 'Failed to get aic confidence score', error });
    }
};

aisocController.DetectionEfficiency = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    try {
        const detectionEfficiency = await aisocService.DetectionEfficiency(date_from, date_to);
        sendSuccess(res, detectionEfficiency);
    } catch (error) {
        logger.error('Error in aisocController.DetectionEfficiency:', error);
        res.status(500).json({ success: false, message: 'Failed to get detection efficiency', error });
    }
};

aisocController.LoginAttempts = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const loginAttempts = await aisocService.LoginAttempts(
            date_from,
            date_to,
            pagination
        );
        sendSuccess(res, loginAttempts);
    } catch (error) {
        logger.error('Error in aisocController.LoginAttempts:', error);
        res.status(500).json({ success: false, message: 'Failed to get login attempts', error });
    }
};

aisocController.LoginAttemptsCount = async (req, res) => {
    const { date_from, date_to } = getDateRange(req);
    const pagination = parsePagination(req.query);
    try {
        const loginAttemptsCount = await aisocService.LoginAttemptsCount(date_from, date_to, pagination);
        sendSuccess(res, loginAttemptsCount);
    } catch (error) {
        logger.error('Error in aisocController.LoginAttemptsCount:', error);
        res.status(500).json({ success: false, message: 'Failed to get login attempts count', error });
    }
};

aisocController.DrillDown = async (req, res) => {
    const { date_from, date_to, view, ...filters } = req.query;
    const pagination = parsePagination(req.query);

    if (!view) {
        return res.status(400).json({ success: false, message: 'view query param is required' });
    }

    try {
        const result = await drilldownService.dispatch(
            view,
            date_from,
            date_to,
            filters,
            pagination
        );
        sendSuccess(res, result);
    } catch (error) {
        logger.error('Error in aisocController.DrillDown:', error);
        res.status(500).json({ success: false, message: 'Failed to load drill-down data', error });
    }
};

module.exports = aisocController;
