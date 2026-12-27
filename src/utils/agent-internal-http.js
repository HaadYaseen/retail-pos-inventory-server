const http = require('http');
const { URL } = require('url');
const axios = require('axios');
const config = require('../config/config');
const { resolveInternalBaseUrl } = require('./agent-internal-http-base');

/** @type {import('http').Server | null} */
let agentHttpServer = null;

/**
 * Register the live HTTP server so agent catalog/domain proxies use the real listen port
 * (avoids ECONNREFUSED when BACKEND_LINK points at the wrong port).
 * @param {import('http').Server} server
 */
const registerAgentHttpServer = (server) => {
    agentHttpServer = server;
};

const stripEmpty = (obj) => {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.entries(obj).forEach(([k, v]) => {
        if (v === undefined || v === null || v === '') return;
        if (typeof v === 'string' && !v.trim()) return;
        out[k] = v;
    });
    return out;
};

const parseResponseBody = (body, headers) => {
    const raw = Buffer.isBuffer(body) ? body.toString('utf8') : String(body || '');
    if (!raw) return null;
    const ctype = String(headers?.['content-type'] || '');
    if (ctype.includes('application/json') || raw.trim().startsWith('{') || raw.trim().startsWith('[')) {
        try {
            return JSON.parse(raw);
        } catch {
            return { message: raw };
        }
    }
    return { message: raw };
};

/**
 * GET through the same Node HTTP server handling user traffic (correct port, no BACKEND_LINK guess).
 */
const internalGetViaServer = ({ path, params, authorization }) => {
    return new Promise((resolve) => {
        if (!agentHttpServer || !agentHttpServer.listening) {
            resolve({
                ok: false,
                status: 0,
                data: { message: 'HTTP server not ready for internal agent GET', error: 'server_not_listening' }
            });
            return;
        }

        const addr = agentHttpServer.address();
        if (!addr || typeof addr === 'string') {
            resolve({
                ok: false,
                status: 0,
                data: { message: 'Cannot resolve internal server address', error: 'server_address' }
            });
            return;
        }

        const host = addr.address === '::' || addr.address === '0.0.0.0' ? '127.0.0.1' : addr.address;
        const port = addr.port;
        const cleanPath = String(path || '').startsWith('/') ? path : `/${path}`;
        const u = new URL(cleanPath, `http://${host}:${port}`);
        Object.entries(stripEmpty(params)).forEach(([k, v]) => u.searchParams.set(k, String(v)));

        const timeoutMs = Math.max(config.server.agentTimeoutMs, 5000);
        const req = http.request(
            {
                hostname: host,
                port,
                path: `${u.pathname}${u.search}`,
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                    ...(authorization ? { Authorization: authorization } : {})
                },
                timeout: timeoutMs
            },
            (res) => {
                const chunks = [];
                res.on('data', (c) => chunks.push(c));
                res.on('end', () => {
                    const status = res.statusCode || 0;
                    const data = parseResponseBody(Buffer.concat(chunks), res.headers);
                    resolve({
                        ok: status >= 200 && status < 300,
                        status,
                        data
                    });
                });
            }
        );

        req.on('timeout', () => {
            req.destroy();
            resolve({
                ok: false,
                status: 0,
                data: { message: 'Internal agent GET timed out', error: 'timeout' }
            });
        });

        req.on('error', (err) => {
            resolve({
                ok: false,
                status: 0,
                data: { message: err.message || 'Internal agent GET failed', error: 'network_error' }
            });
        });

        req.end();
    });
};

/** Axios fallback when server handle is not registered (e.g. unit tests). */
const internalGetViaAxios = async ({ path, params, authorization }) => {
    const base = resolveInternalBaseUrl();
    const cleanPath = String(path || '').startsWith('/') ? path : `/${path}`;
    const url = `${base}${cleanPath}`;
    try {
        const response = await axios.get(url, {
            params: stripEmpty(params),
            headers: {
                ...(authorization ? { Authorization: authorization } : {}),
                Accept: 'application/json'
            },
            timeout: Math.max(config.server.agentTimeoutMs, 5000),
            validateStatus: () => true
        });
        return {
            ok: response.status >= 200 && response.status < 300,
            status: response.status,
            data: response.data
        };
    } catch (err) {
        return {
            ok: false,
            status: 0,
            data: { message: err.message || 'Agent GET failed', error: 'network_error' }
        };
    }
};

/**
 * Preferred internal GET for agent catalog + domain downstream proxies.
 */
const agentInternalGet = async ({ path, params, authorization }) => {
    if (agentHttpServer?.listening) {
        return internalGetViaServer({ path, params, authorization });
    }
    return internalGetViaAxios({ path, params, authorization });
};

module.exports = {
    registerAgentHttpServer,
    agentInternalGet,
    internalGetViaServer,
    internalGetViaAxios
};
