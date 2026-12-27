const config = require('../config/config');

/** Prefer 127.0.0.1 over localhost — avoids IPv6 ::1 connection failures on Windows. */
const normalizeInternalBaseUrl = (base) =>
    String(base || '')
        .replace(/\/$/, '')
        .replace(/:\/\/localhost(?=[:/]|$)/gi, '://127.0.0.1');

/** Set at server.listen() so agent proxies always hit the real port (not stale BACKEND_LINK). */
let runtimeInternalBaseUrl = '';

const setAgentRuntimeInternalBaseUrl = (url) => {
    runtimeInternalBaseUrl = url ? normalizeInternalBaseUrl(url) : '';
};

const resolveInternalBaseUrl = () => {
    const explicit = config.server.agentInternalHttpBaseUrl;
    if (explicit) return normalizeInternalBaseUrl(explicit);
    if (runtimeInternalBaseUrl) return runtimeInternalBaseUrl;
    return `http://127.0.0.1:${config.server.port}`;
};

module.exports = {
    normalizeInternalBaseUrl,
    setAgentRuntimeInternalBaseUrl,
    resolveInternalBaseUrl
};
