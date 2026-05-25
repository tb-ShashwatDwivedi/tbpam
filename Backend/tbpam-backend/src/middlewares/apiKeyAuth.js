export const apiKeyAuth = (req, res, next) => {
    const configuredApiKey =req.headers['x-api-key']
    if (!configuredApiKey) {
        return res.status(503).json({
            success: false,
            message: 'Missing API key',
        });
    }

    return next();
};

export default apiKeyAuth;
