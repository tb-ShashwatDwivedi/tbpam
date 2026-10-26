import { commandRequestService } from '../services/commandRequestService.js';

export const commandRequestController = {};

const VALID_LIST_STATUSES = ['hold', 'pending', 'approved', 'rejected'];

const normalizeListStatus = (value) => {
  const status = String(value ?? '').trim().toLowerCase();
  return VALID_LIST_STATUSES.includes(status) ? status : undefined;
};

const getActorFromRequest = (req) => ({
  username: req.pam_current_user?.username || req.body?.username || 'unknown',
  role: req.body?.role || req.pam_current_user?.attributes?.role || null,
});

commandRequestController.createRequest = async (req, res) => {
  try {
    const result = await commandRequestService.createRequest(
      req.body,
      getActorFromRequest(req),
    );
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] createRequest error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

commandRequestController.editRequest = async (req, res) => {
  try {
    const result = await commandRequestService.editRequest(req.params.id, req.body, getActorFromRequest(req));
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] editRequest error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
}

commandRequestController.changeRequestStatus = async (req, res) => {
  try {
    const result = await commandRequestService.changeRequestStatus(req.params.id, req.body, getActorFromRequest(req));
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] changeRequestStatus error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
}

commandRequestController.deleteRequest = async (req, res) => {
  try {
    const result = await commandRequestService.deleteRequest(req.params.id);
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] deleteRequest error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

commandRequestController.getMyRequests = async (req, res) => {
  try {
    const username = req.pam_current_user?.username || 'unknown';
    if (!username || username === 'unknown') {
      return res.status(400).json({ success: false, message: 'username is required' });
    }
    const search = req.query.search || '';
    const status = normalizeListStatus(req.query.status);
    const result = await commandRequestService.getMyRequests(username, {
      search,
      status,
    });
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] getMyRequests error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
}

commandRequestController.getAllRequests = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 0;
    const limit = parseInt(req.query.limit, 10) || 10;
    const search = req.query.search || '';
    const status = normalizeListStatus(req.query.status);

    const result = await commandRequestService.getAllRequests({
      search,
      status,
      page,
      limit,
    });
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] getAllRequests error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

commandRequestController.checkCommandRestriction = async (req, res) => {
  try {
    const username = req.query.username || req.pam_current_user?.username;
    const asset_id = req.query.asset_id || req.query.assetId || '';
    const command = req.query.command || '';

    const exclude_request_id = req.query.exclude_request_id || req.query.excludeRequestId || '';

    const result = await commandRequestService.checkCommandRestriction({
      username,
      asset_id,
      command,
      exclude_request_id,
    });
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] checkCommandRestriction error:', error.message);
    res.status(500).json({
      success: false,
      message: error.message,
      data: { restricted: false },
    });
  }
};
