import { assetRequestService } from '../services/assetRequestService.js';

export const assetRequestController = {};

const getActorFromRequest = (req) => ({
    username: req.pam_current_user?.username || req.body?.username || 'unknown',
    role: req.body?.role || req.pam_current_user?.attributes?.role || null,
});

assetRequestController.createRequest = async (req, res) => {
    try {
        const result = await assetRequestService.createRequest(req.body, getActorFromRequest(req));
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] createRequest error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.getMyRequests = async (req, res) => {
    try {
        const username = req.query.username || req.pam_current_user?.username;
        if (!username || username === 'unknown') {
            return res.status(400).json({ success: false, message: 'username is required' });
        }
        const page = parseInt(req.query.page, 10) || 0;
        const limit = parseInt(req.query.limit, 10) || 10;
        const search = req.query.search || '';
        const status = req.query.status || '';
        const priority = req.query.priority || '';
        const type = req.query.type || '';

        const result = await assetRequestService.getRequests({
            username,
            type: type || undefined,
            status: status || undefined,
            priority: priority || undefined,
            search,
            page,
            limit,
        });
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] getMyRequests error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.getAllRequests = async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 0;
        const limit = parseInt(req.query.limit, 10) || 10;
        const search = req.query.search || '';
        const status = req.query.status || '';
        const priority = req.query.priority || '';
        const type = req.query.type || '';
        const username = req.query.username || '';

        const result = await assetRequestService.getRequests({
            username: username || undefined,
            type: type || undefined,
            status: status || undefined,
            priority: priority || undefined,
            search,
            page,
            limit,
        });
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] getAllRequests error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.getRequestStats = async (req, res) => {
    try {
        const result = await assetRequestService.getRequestStats();
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] getRequestStats error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.getRequest = async (req, res) => {
    try {
        const id = req.params.id;
        if (!/^\d+$/.test(String(id))) {
            return res.status(404).json({ success: false, message: 'Asset request not found' });
        }
        const result = await assetRequestService.getRequestById(id);
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] getRequest error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.updateRequest = async (req, res) => {
    try {
        const id = req.params.id;
        if (!/^\d+$/.test(String(id))) {
            return res.status(404).json({ success: false, message: 'Asset request not found' });
        }
        const result = await assetRequestService.updateRequest(
            id,
            req.body,
            getActorFromRequest(req),
            req.pam_auth_token
        );
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] updateRequest error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.deleteRequest = async (req, res) => {
    try {
        const id = req.params.id;
        if (!/^\d+$/.test(String(id))) {
            return res.status(404).json({ success: false, message: 'Asset request not found' });
        }
        const result = await assetRequestService.deleteRequest(
            id,
            getActorFromRequest(req),
            req.pam_auth_token
        );
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] deleteRequest error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.changeRequestStatus = async (req, res) => {
    try {
        const { status, comment, comments } = req.body;
        if (!status) {
            return res.status(400).json({ success: false, message: 'status is required' });
        }
        const id = req.params.id;
        if (!/^\d+$/.test(String(id))) {
            return res.status(404).json({ success: false, message: 'Asset request not found' });
        }
        const result = await assetRequestService.changeRequestStatus(
            id,
            status,
            getActorFromRequest(req),
            { comment, comments },
            req.pam_auth_token
        );
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] changeRequestStatus error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.checkAssetAccess = async (req, res) => {
    try {
        const username = req.query.username || req.pam_current_user?.username;
        const asset_id = req.query.asset_id || req.query.assetId || '';

        const result = await assetRequestService.checkAssetAccess({ username, asset_id });
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] checkAssetAccess error:', error.message);
        res.status(500).json({
            success: false,
            message: error.message,
            data: { allowed: false },
        });
    }
};

assetRequestController.listAvailableAssets = async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 0;
        const limit = parseInt(req.query.limit, 10) || 10;
        const search = req.query.search || '';
        const protocol = req.query.protocol || '';
        const authMode = req.query.auth_mode || req.query.authMode || '';
        const eligibility = req.query.eligibility || '';

        const result = await assetRequestService.listAvailableAssets({
            page,
            limit,
            search,
            protocol,
            authMode,
            eligibility,
        });
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] listAvailableAssets error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

assetRequestController.getWorkflowLogs = async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 0;
        const limit = parseInt(req.query.limit, 10) || 10;
        const search = req.query.search || '';
        const request_id = req.query.request_id ? parseInt(req.query.request_id, 10) : undefined;
        const asset_id = req.query.asset_id || '';
        const status = req.query.status || '';

        const result = await assetRequestService.getWorkflowLogs({
            request_id,
            asset_id: asset_id || undefined,
            status: status || undefined,
            search,
            page,
            limit,
        });
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[AssetRequest] getWorkflowLogs error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};
