const config = require('../config/config');

/**
 * @param {string} raw
 */
function cleanEnvUrl(raw) {
    let s = String(raw || '').trim();
    if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
        s = s.slice(1, -1).trim();
    }
    return s.replace(/\/$/, '');
}

/**
 * @param {string} baseUrl
 */
function isPrivateOrLocalBaseUrl(baseUrl) {
    try {
        const u = new URL(baseUrl);
        const h = u.hostname.toLowerCase();
        if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0') {
            return true;
        }
        if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) {
            return true;
        }
    } catch {
        return true;
    }
    return false;
}

/**
 * Base URL that phones / WhatsApp can open (never localhost).
 * @param {{ allowPrivate?: boolean }} [opts]
 * @returns {string|null}
 */
function resolvePublicApiBaseUrl(opts = {}) {
    const allowPrivate = Boolean(opts.allowPrivate);
    const candidates = [
        config.server.publicApiBaseUrl,
        config.server.backendLink
    ]
        .map(cleanEnvUrl)
        .filter(Boolean);

    for (const base of candidates) {
        if (!allowPrivate && isPrivateOrLocalBaseUrl(base)) {
            continue;
        }
        return base;
    }

    if (allowPrivate) {
        const internal = cleanEnvUrl(config.server.agentInternalHttpBaseUrl);
        if (internal) return internal;
        return `http://127.0.0.1:${config.server.port || 4000}`;
    }

    return null;
}

module.exports = {
    cleanEnvUrl,
    isPrivateOrLocalBaseUrl,
    resolvePublicApiBaseUrl
};
