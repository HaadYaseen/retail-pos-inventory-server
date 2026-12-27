// Load environment variables
const dotenv = require('dotenv').config();

if (dotenv.error) {
    console.error('Warning: Unable to load .env file. Defaulting to environment variables.');
}

const http = require('http');
const mongoose = require('mongoose');
const app = require('./app'); // Ensure this path is correctly set
const config = require('./src/config/config'); // Ensure this path is correctly set
const { attachSocketServer } = require('./src/socket/io-server');
const { isWhatsAppRuntimeEnabled } = require('./src/utils/whatsapp-runtime');
const { registerAgentHttpServer } = require('./src/utils/agent-internal-http');
const { setAgentRuntimeInternalBaseUrl } = require('./src/utils/agent-internal-http-base');
const port = config.server.port;
const server = http.createServer(app);
registerAgentHttpServer(server);
let isShuttingDown = false;

attachSocketServer(server);

let restoreWhatsAppSessions = async () => {};
let stopAllSessions = async () => {};
if (isWhatsAppRuntimeEnabled()) {
    ({ restoreWhatsAppSessions, stopAllSessions } = require('./src/services/whatsapp-session-manager'));
}

const waitForMongoReady = (timeoutMs = 30000) =>
    new Promise((resolve) => {
        if (mongoose.connection.readyState === 1) {
            resolve(true);
            return;
        }
        const onConnected = () => {
            cleanup();
            resolve(true);
        };
        const timer = setTimeout(() => {
            cleanup();
            console.warn('[Server] MongoDB not ready before WhatsApp restore timeout');
            resolve(false);
        }, timeoutMs);
        const cleanup = () => {
            clearTimeout(timer);
            mongoose.connection.removeListener('connected', onConnected);
        };
        mongoose.connection.once('connected', onConnected);
    });

server.listen(port, () => {
    const addr = server.address();
    const host = addr && (addr.address === '::' || addr.address === '0.0.0.0') ? '127.0.0.1' : addr?.address || '127.0.0.1';
    const listenPort = addr?.port || port;
    setAgentRuntimeInternalBaseUrl(`http://${host}:${listenPort}`);
    console.log(`Server running on http://${host}:${listenPort} at ${new Date().toString()} on ${config.server.nodeEnv} environment with process ID`);
    waitForMongoReady()
        .then(() => {
            if (isWhatsAppRuntimeEnabled()) {
                return restoreWhatsAppSessions();
            }
            console.log('[WhatsApp] skipped (not enabled on this runtime)');
        })
        .catch((e) => console.error('[WhatsApp] restore sessions:', e?.message || e));
});

server.on('error', (err) => {
    handleServerError(err, server);
});

const shutdownGracefully = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
    try {
        await stopAllSessions();
    } catch (e) {
        console.error('[Server] stopAllSessions failed:', e?.message || e);
    }
    server.close(() => {
        console.log('[Server] HTTP server closed.');
        process.exit(0);
    });
    setTimeout(() => {
        console.error('[Server] Force exit after shutdown timeout.');
        process.exit(1);
    }, 10000).unref();
};

process.on('SIGINT', () => {
    shutdownGracefully('SIGINT').catch(() => process.exit(1));
});
process.on('SIGTERM', () => {
    shutdownGracefully('SIGTERM').catch(() => process.exit(1));
});

function handleServerError(err, server) {
    console.error(`Handling server error: ${err.message}`);
    server.close(() => {
        console.log('Server shut down due to an error.');
        /* eslint-disable */
        process.exit(1);
    });
}
