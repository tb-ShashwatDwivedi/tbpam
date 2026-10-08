import { directAccessService } from '../services/directAccessService.js';

export const directAccessController = {};

const send = (res, response) => {
  res.status(response.status || 500).json(response);
};

directAccessController.getSummary = async (req, res) => {
  try {
    send(res, await directAccessService.getSummary());
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.getConfig = async (req, res) => {
  try {
    send(res, await directAccessService.getConfig());
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.listFindings = async (req, res) => {
  try {
    send(res, await directAccessService.listFindings(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.patchFinding = async (req, res) => {
  try {
    send(res, await directAccessService.patchFinding(req.params.id, req.body));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.listTargets = async (req, res) => {
  try {
    send(res, await directAccessService.listTargets());
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.listSshAssets = async (req, res) => {
  try {
    send(res, await directAccessService.listSshAssets(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.listRdpAssets = async (req, res) => {
  try {
    send(res, await directAccessService.listRdpAssets(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.patchTarget = async (req, res) => {
  try {
    send(res, await directAccessService.patchTarget(req.params.connectionId, req.body));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.listRuns = async (req, res) => {
  try {
    send(res, await directAccessService.listRuns(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.collectTarget = async (req, res) => {
  try {
    send(res, await directAccessService.collectTarget(req.params.connectionId));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.triggerRun = async (req, res) => {
  try {
    send(res, await directAccessService.triggerRun(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.getEvent = async (req, res) => {
  try {
    send(res, await directAccessService.getEvent(req.params.id));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.listEvents = async (req, res) => {
  try {
    send(res, await directAccessService.listEvents(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

directAccessController.reprocessCorrelation = async (req, res) => {
  try {
    send(res, await directAccessService.reprocessCorrelation(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message });
  }
};

export default directAccessController;
