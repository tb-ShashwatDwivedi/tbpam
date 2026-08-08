import { X_API_KEY } from '../constants/constant.js';

export const apiKeyAuth = (req, res, next) => {
    const configuredApiKey = req.headers[X_API_KEY.toLowerCase()] || req.headers['x-api-key'];
    const expectedApiKey = process.env.X_API_KEY;

    if (!configuredApiKey || configuredApiKey !== expectedApiKey) {
        return res.status(401).json({
            success: false,
            message: 'Invalid or missing API key',
        });
    }

    return next();
};

export default apiKeyAuth;
