const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const dotenv = require('dotenv');
const fs = require('fs');
const http = require('http');
const https = require('https');
const { buildHttpsOptions } = require('./Utils/tlsOptions');

dotenv.config();

const aisocRouter = require('./Routes/aisoc');
const swaggerRouter = require('./Routes/swagger');

const port = process.env.PORT || 9008;
const sslKeyPath = process.env.SSL_KEY_PATH;
const sslCertPath = process.env.SSL_CERT_PATH;
const isHttpsEnabled =
    process.env.HTTPS_ENABLED === 'true' ||
    (Boolean(sslKeyPath && sslCertPath) &&
        fs.existsSync(sslKeyPath) &&
        fs.existsSync(sslCertPath));

const app = express();

app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));

// Clickjacking protection
app.use((req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    next();
});

app.use((req, res, next) => {
    req.setTimeout(300000);
    res.setTimeout(300000);
    next();
});

app.use('/ai-soc', aisocRouter);
app.use('/api/docs', swaggerRouter);

app.use((err, req, res, next) => {
    console.error('Global Error Handler:', err);
    res.status(500).json({
        success: false,
        message: 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

function listen(server, protocol) {
    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            console.error(
                `Port ${port} already in use. Stop the other ai-soc instance, or run: npm run dev:clean`
            );
            process.exit(1);
        }
        throw err;
    });
    server.listen(port, () => {
        console.log(`${protocol} Server running at ${protocol.toLowerCase()}://localhost:${port}`);
    });
}

if (isHttpsEnabled) {
    listen(https.createServer(buildHttpsOptions(sslKeyPath, sslCertPath), app), 'HTTPS');
} else {
    if (sslKeyPath || sslCertPath) {
        console.warn('SSL certs not found; starting HTTP server');
    }
    listen(http.createServer(app), 'HTTP');
}

module.exports = app;
