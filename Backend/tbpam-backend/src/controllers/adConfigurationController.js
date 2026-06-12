import { adConfigurationService } from '../services/adConfigurationService.js';

export const adConfigurationController = {};

const getRemoteServerFromRequest = () => ({
    ip: process.env.TBPAM_CORE_HOST || '192.168.0.184',
    username: process.env.TBPAM_CORE_USERNAME || 'root',
    password: process.env.TBPAM_CORE_PASSWORD || '1234',
    port: parseInt(process.env.TBPAM_CORE_SSH_PORT || '22', 10),
});

adConfigurationController.createAdConfiguration = async (req, res) => {
    try {
        const response = await adConfigurationService.createAdConfiguration(
            req.body,
            getRemoteServerFromRequest(),
        );
        res.status(response.status || 500).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || 'Internal Server Error' });
    }
};

adConfigurationController.getAdConfigurations = async (req, res) => {
    try {
        const response = await adConfigurationService.getAdConfigurations();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || 'Internal Server Error' });
    }
};

adConfigurationController.getAdConfigurationById = async (req, res) => {
    try {
        const response = await adConfigurationService.getAdConfigurationById(req.params.id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || 'Internal Server Error' });
    }
};

adConfigurationController.updateAdConfiguration = async (req, res) => {
    try {
        const response = await adConfigurationService.updateAdConfiguration(
            req.params.id,
            req.body,
            getRemoteServerFromRequest(),
        );
        res.status(response.status || 500).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || 'Internal Server Error' });
    }
};

adConfigurationController.deleteAdConfiguration = async (req, res) => {
    try {
        const response = await adConfigurationService.deleteAdConfiguration(req.params.id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || 'Internal Server Error' });
    }
};
