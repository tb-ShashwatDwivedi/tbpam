import { scannerService } from '../services/scannerService.js';

export const scannerController = {};

const send = (res, response) => {
  res.status(response.status || 500).json(response);
};

scannerController.listScanners = async (req, res) => {
  try {
    send(res, await scannerService.listScanners());
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.getScannerById = async (req, res) => {
  try {
    send(res, await scannerService.getScannerById(req.params.id));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.createScanner = async (req, res) => {
  try {
    send(res, await scannerService.createScanner(req.body));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.updateScanner = async (req, res) => {
  try {
    send(res, await scannerService.updateScanner(req.params.id, req.body));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.deleteScanner = async (req, res) => {
  try {
    send(res, await scannerService.deleteScanner(req.params.id));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.checkScannerHealth = async (req, res) => {
  try {
    send(res, await scannerService.checkScannerHealth(req.params.id));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.checkEndpointHealth = async (req, res) => {
  try {
    send(res, await scannerService.checkEndpointHealth(req.body));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.listFileScanEvents = async (req, res) => {
  try {
    send(res, await scannerService.listFileScanEvents(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.exportFileScanEvents = async (req, res) => {
  try {
    send(res, await scannerService.listFileScanEvents({ ...req.query, export: 'true' }));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.listPendingFileReviews = async (req, res) => {
  try {
    send(res, await scannerService.listFileScanEvents({ ...req.query, forReview: 'true' }));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.getFileScanEventStats = async (req, res) => {
  try {
    send(res, await scannerService.getFileScanEventStats(req.query));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.updateFileScanEventOutcome = async (req, res) => {
  try {
    send(res, await scannerService.updateFileScanEventOutcome(req.params.id, req.body));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.getFileScanEventStatus = async (req, res) => {
  try {
    send(res, await scannerService.getFileScanEventStatus(req.params.id));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.reviewFileScanEvent = async (req, res) => {
  try {
    send(res, await scannerService.reviewFileScanEvent(
      req.params.id,
      req.body,
      req.pam_current_user || {},
    ));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.scanFileForTransfer = async (req, res) => {
  try {
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    const response = await scannerService.scanFileBuffer({
      buffer,
      fileSizeBytes: buffer.length,
      metadata: {
        fileName: req.get('x-file-name') || req.query.file_name,
        username: req.get('x-username') || req.query.username,
        sessionId: req.get('x-session-id') || req.query.session_id,
        transferId: req.get('x-transfer-id'),
        direction: req.get('x-transfer-direction'),
        source: req.get('x-source-path'),
        destination: req.get('x-destination-path'),
        contentType: req.get('x-file-content-type') || req.get('content-type'),
        connectionId: req.get('x-connection-id'),
        connectionName: req.get('x-connection-name'),
        assetHostname: req.get('x-asset-hostname'),
        assetIp: req.get('x-asset-ip'),
      },
    });
    send(res, response);
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};


scannerController.auditTransfer = async (req, res) => {
  try {
    send(res, await scannerService.auditTransfer(req.body || {}));
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};
