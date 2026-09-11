import {
    syslogConfigurationService,
    getRemoteServerFromEnv,
} from '../services/syslogConfigurationService.js';

export const syslogConfigurationController = {};

syslogConfigurationController.configureSyslog = async (req, res) => {
    try {
        const response = await syslogConfigurationService.configureSyslog(
            req.body,
            getRemoteServerFromEnv(),
        );
        res.status(response.status || 500).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error',
        });
    }
};

syslogConfigurationController.getSyslogConfiguration = async (req, res) => {
    try {
        const response = await syslogConfigurationService.getSyslogConfiguration(
            getRemoteServerFromEnv(),
        );
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error',
        });
    }
};

syslogConfigurationController.deleteSyslogConfiguration = async (req, res) => {
    try {
        const response = await syslogConfigurationService.deleteSyslogConfiguration(
            getRemoteServerFromEnv(),
        );
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error',
        });
    }
};
