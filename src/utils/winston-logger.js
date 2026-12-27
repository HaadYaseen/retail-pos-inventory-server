/* eslint-disable security/detect-non-literal-fs-filename */
const winston = require('winston');
const expressWinston = require('express-winston');
const path = require('path');
const fs = require('fs');
const DailyRotateFile = require('winston-daily-rotate-file');
const isProd = process.env.NODE_ENV === 'prod';
const logsDirectory = process.env.LOGS_DIR || '/tmp/logs';
const expressLogsDirectory = path.join(logsDirectory, 'express');
const expressErrorsLogsDirectory = path.join(logsDirectory, 'express-errors');

// Function to ensure a directory exists
const ensureDirectoryExists = (dir) => {
    try {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
            // console.log(`✅ Directory created: ${dir}`);
        } else {
            // console.log(`ℹ️ Directory already exists: ${dir}`);
        }
    } catch (error) {
        console.error(`❌ Failed to create directory: ${dir}`, error);
    }
};

// Ensure all necessary directories exist
ensureDirectoryExists(logsDirectory);
ensureDirectoryExists(expressLogsDirectory);
ensureDirectoryExists(expressErrorsLogsDirectory);

// Check /tmp directory permissions
// console.log('Checking /tmp directory permissions...');
try {
    fs.writeFileSync('/tmp/test.txt', 'test');
    // console.log('✅ /tmp is writable');
    fs.unlinkSync('/tmp/test.txt'); // Cleanup test file
} catch (error) {
    console.error('❌ /tmp is not writable:', error);
}

const logFormat = winston.format.combine(
    winston.format.timestamp({
        format: 'YYYY-MM-DD HH:mm:ss'
    }),
    winston.format.json()
);

// Logger for general logs
const logger = winston.createLogger({
    format: logFormat,
    defaultMeta: { service: 'user-service' },
    transports: [
        new DailyRotateFile({
            filename: path.join(expressLogsDirectory, 'express-logs-%DATE%.log'),
            datePattern: 'YYYY-MM-DD',
            zippedArchive: true,
            maxSize: '20m',
            maxFiles: '14d'
        })
    ]
});

// Middleware for logging requests (console → PM2, files → LOGS_DIR)
const expressLogger = expressWinston.logger({
    format: winston.format.combine(winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }), winston.format.simple()),
    transports: [
        new winston.transports.Console(),
        new DailyRotateFile({
            filename: path.join(expressLogsDirectory, 'access-%DATE%.log'),
            datePattern: 'YYYY-MM-DD',
            zippedArchive: true,
            maxSize: '20m',
            maxFiles: '14d'
        })
    ],
    meta: false,
    msg: '{{req.method}} {{req.url}} {{res.statusCode}} {{res.responseTime}}ms',
    ignoreRoute: (req) => req.url === '/favicon.ico'
});

// Middleware for logging errors
const expressErrorLogger = expressWinston.errorLogger({
    format: logFormat,
    transports: [
        new DailyRotateFile({
            filename: path.join(expressErrorsLogsDirectory, 'error-logs-%DATE%.log'),
            datePattern: 'YYYY-MM-DD',
            zippedArchive: true,
            maxSize: '20m',
            maxFiles: '14d',
            handleExceptions: true,
            level: isProd ? 'info' : 'verbose'
        })
    ],
    exitOnError: false
});

module.exports = {
    expressLogger,
    expressErrorLogger,
    logger
};
