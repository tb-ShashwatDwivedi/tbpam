import { itsmService } from '../services/itsmService.js';

export const itsmController = {};

itsmController.createTicket = async (req, res) => {
    try {
        const { username, asset_name, asset_ip, start_time, end_time } = req.body;
        const result = await itsmService.createTicket({ username, asset_name, asset_ip, start_time, end_time });
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[ITSM] createTicket error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

itsmController.getTickets = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const result = await itsmService.getTickets({ page, limit });
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[ITSM] getTickets error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

itsmController.getTicket = async (req, res) => {
    try {
        const result = await itsmService.getTicket(req.params.id);
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[ITSM] getTicket error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

itsmController.cancelTicket = async (req, res) => {
    try {
        const result = await itsmService.cancelTicket(req.params.id);
        res.status(result.status).json(result);
    } catch (error) {
        console.error('[ITSM] cancelTicket error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};
