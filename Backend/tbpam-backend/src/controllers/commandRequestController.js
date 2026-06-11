import { request } from 'express';
import { commandRequestService } from '../services/commandRequestService.js';

export const commandRequestController = {};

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
    const result = await commandRequestService.getMyRequests(username);
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] getMyRequests error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
}

commandRequestController.getAllRequests = async (req, res) => {
  try {
    const result = await commandRequestService.getAllRequests();
    res.status(result.status).json(result);
  } catch (error) {
    console.error('[CommandRequest] getAllRequests error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
}
