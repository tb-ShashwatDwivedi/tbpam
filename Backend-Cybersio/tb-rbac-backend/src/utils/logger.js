const winston = require('winston');
const path = require('path');

// Load environment variables directly from .env
require('dotenv').config();

// Create logs directory if it doesn't exist
const fs = require('fs');
const logFile = process.env.LOG_FILE || 'logs/auth-service.log';
const logDir = path.dirname(logFile);
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({
      format: 'YYYY-MM-DD HH:mm:ss'
    }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'rbac-authorization-service' },
  transports: [
    new winston.transports.File({
      filename: logFile,
      level: 'info'
    }),
    new winston.transports.File({
      filename: path.join(logDir, 'error.log'),
      level: 'error'
    })
  ]
});

// Console logging toggle (works even in production)
// Set LOG_TO_CONSOLE=true in .env to always see logs in terminal
const shouldLogToConsole = (process.env.LOG_TO_CONSOLE || 'true').toLowerCase() === 'true';
if (shouldLogToConsole) {
  logger.add(new winston.transports.Console({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.printf(info => {
        const base = `${info.timestamp || new Date().toISOString()} ${info.level}`;
        const message = typeof info.message === 'string' ? info.message : JSON.stringify(info.message);
        return `${base}: ${message}`;
      })
    )
  }));
}

module.exports = logger;
