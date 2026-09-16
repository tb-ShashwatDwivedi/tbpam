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

scannerController.getFileScanEventStats = async (req, res) => {
  try {
    send(res, await scannerService.getFileScanEventStats());
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};

scannerController.scanFileForTransfer = async (req, res) => {
  try {
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    const response = await scannerService.scanFileBuffer({
      buffer,
      scannerId: req.query.scanner_id || req.query.scannerId || null,
      fileName: req.get('x-file-name') || req.query.file_name || null,
      fileSizeBytes: buffer.length,
      username: req.get('x-username') || req.query.username || null,
      sessionId: req.get('x-session-id') || req.query.session_id || null,
    });
    send(res, response);
  } catch (error) {
    send(res, { status: 500, success: false, message: error.message || 'Internal Server Error' });
  }
};
