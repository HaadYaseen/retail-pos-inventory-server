const { resolveInternalBaseUrl } = require('../services/agent-get-action-http');

const safeCommandSummary = (cmd) => {
    if (!cmd || typeof cmd !== 'object') return null;
    try {
        return JSON.parse(
            JSON.stringify({
                kind: cmd.kind,
                intent: cmd.intent,
                confidence: cmd.confidence,
                requiresConfirmation: Boolean(cmd.requiresConfirmation),
                payload: cmd.payload || {}
            })
        );
    } catch {
        return {
            kind: cmd.kind,
            intent: cmd.intent,
            confidence: cmd.confidence,
            requiresConfirmation: Boolean(cmd.requiresConfirmation)
        };
    }
};

const normalizePath = (p) => {
    if (!p) return '';
    const s = String(p).trim();
    if (!s) return '';
    return s.startsWith('/') ? s : `/${s}`;
};

/** Build query string exactly as sent on the internal GET (axios params). */
const buildQueryString = (q) => {
    if (!q || typeof q !== 'object') return '';
    const entries = Object.entries(q).filter(
        ([, v]) => v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '')
    );
    if (entries.length === 0) return '';
    const usp = new URLSearchParams();
    entries.forEach(([k, v]) => {
        if (Array.isArray(v)) {
            v.forEach((item) => usp.append(k, String(item)));
        } else if (v !== null && typeof v === 'object') {
            usp.set(k, JSON.stringify(v));
        } else {
            usp.set(k, String(v));
        }
    });
    return usp.toString();
};

/** Path segment values substituted into the catalog template (e.g. :id). */
const pathParameterValues = (pl) => {
    const names = Array.isArray(pl.pathParams) ? pl.pathParams : [];
    const args = pl.args && typeof pl.args === 'object' ? pl.args : {};
    const out = {};
    names.forEach((n) => {
        if (Object.prototype.hasOwnProperty.call(args, n)) out[n] = args[n];
    });
    return out;
};

/** JSON preview of API body for logs (truncated for very large payloads). */
const summarizeResponseBody = (agentApiResult, maxLen = 48000) => {
    if (!agentApiResult) return null;
    const wrap = agentApiResult.data;
    const payload =
        wrap && typeof wrap === 'object' && Object.prototype.hasOwnProperty.call(wrap, 'payload')
            ? wrap.payload
            : wrap;
    if (payload === undefined || payload === null) {
        return { empty: true, note: 'No body (null/undefined).' };
    }
    try {
        const str = JSON.stringify(payload, null, 2);
        if (str.length <= maxLen) {
            return { format: 'json', truncated: false, characterCount: str.length, body: payload };
        }
        return {
            format: 'json',
            truncated: true,
            characterCount: str.length,
            bodyAsText: `${str.slice(0, maxLen)}\n… [truncated, total ${str.length} chars]`
        };
    } catch {
        const s = String(payload);
        return {
            format: 'string',
            truncated: s.length > maxLen,
            bodyAsText: s.length > maxLen ? `${s.slice(0, maxLen)}…` : s
        };
    }
};

const resolveSkippedHttpReason = ({ result, finalCommand, agentApiResult }) => {
    if (agentApiResult) return null;
    if (!(result.command?.kind === 'backend' && result.command?.intent === 'backend_action')) {
        return 'No catalog GET for this turn (e.g. open a page, small talk, or non-data intent).';
    }
    if (result.command?.requiresConfirmation) {
        return 'Needs user confirmation first — GET runs after they confirm.';
    }
    const pl = finalCommand?.payload || {};
    const missing = pl.missingPathParams || [];
    if (Array.isArray(missing) && missing.length > 0) {
        return `Missing path parameters: ${missing.join(', ')}`;
    }
    const method = String(pl.method || 'GET').toUpperCase();
    if (method !== 'GET') {
        return `Only GET is auto-invoked; command had ${method}.`;
    }
    if (!pl.resolvedPath) {
        return 'No resolvedPath after preparing the action.';
    }
    return 'GET was not executed (see server logs).';
};

/**
 * Audit lifecycle focused on the real HTTP endpoint, path params, query filters, and response.
 */
const buildSuperAdminLifecycle = ({
    message,
    currentPath,
    conversationId,
    traceId,
    result,
    finalCommand,
    agentApiResult,
    streamedText,
    streamResult
}) => {
    const steps = [];
    const now = () => new Date().toISOString();

    const pl = finalCommand?.payload || {};
    const pathNorm = normalizePath(pl.resolvedPath);
    const base = resolveInternalBaseUrl();
    const queryParameters = pl.query && typeof pl.query === 'object' ? pl.query : {};
    const qs = buildQueryString(queryParameters);
    const fullUrlBase = pathNorm ? `${base}${pathNorm}` : '';
    const fullUrlWithQuery = qs ? `${fullUrlBase}?${qs}` : fullUrlBase;
    const pathParamsApplied = pathParameterValues(pl);
    const method = String(pl.method || 'GET').toUpperCase();
    const pathWithQueryForSummary = pathNorm ? (qs ? `${pathNorm}?${qs}` : pathNorm) : '';
    const skipReason = resolveSkippedHttpReason({ result, finalCommand, agentApiResult });

    steps.push({
        at: now(),
        key: 'user',
        title: '1. What the user typed',
        detail: {
            text: message,
            clientPath: currentPath || '',
            conversationId: String(conversationId || '')
        }
    });

    steps.push({
        at: now(),
        key: 'api_request',
        title: '2. Actual endpoint & parameters (this is the real request)',
        detail: {
            oneLineSummary: pathNorm ? `${method} ${pathWithQueryForSummary}` : `${method} (no resolved path)`,
            httpMethod: method,
            /** Final path only, e.g. /api/sale/all */
            endpointPath: pathNorm || null,
            /** Catalog template before substitution, e.g. /api/sale/get/:id */
            catalogPathTemplate: pl.path || '',
            /** Values substituted into :param segments */
            pathParameters: pathParamsApplied,
            /** Query string filters (pagination, status, etc.) sent as ?key=value */
            queryFilters: queryParameters,
            queryString: qs,
            noQueryFilters: !qs,
            /** Copy-paste full URL used by the agent’s internal GET */
            fullUrl: fullUrlWithQuery || fullUrlBase || null,
            internalApiBase: base,
            actionCatalogId: pl.actionId || '',
            callWasExecuted: Boolean(agentApiResult),
            whyCallDidNotRun: agentApiResult ? null : skipReason,
            response: agentApiResult
                ? {
                      httpStatus: agentApiResult.status,
                      ok: agentApiResult.ok,
                      body: summarizeResponseBody(agentApiResult)
                  }
                : null
        }
    });

    steps.push({
        at: now(),
        key: 'stream',
        title: '3. Assistant reply shown to the user',
        detail: {
            provider: streamResult?.providerUsed || '',
            model: streamResult?.modelUsed || '',
            characterCount: String(streamedText || '').length,
            fullAssistantText: streamedText || ''
        }
    });

    steps.push({
        at: now(),
        key: 'frontend',
        title: '4. Command payload for the web app',
        detail: {
            traceId,
            conversationId: String(conversationId || ''),
            requiresConfirmation: Boolean(finalCommand?.requiresConfirmation),
            commandToClient: safeCommandSummary(finalCommand),
            agentApiResultToClient: agentApiResult || null
        }
    });

    steps.push({
        at: now(),
        key: 'classifier',
        title: '5. Classifier / routing (optional detail)',
        detail: {
            summaryLine: result.message || '',
            providerUsed: result.providerUsed || '',
            modelUsed: result.modelUsed || '',
            selectionStrategy: result.selectionStrategy || '',
            routing: result.routing || {},
            topCandidates: Array.isArray(result.candidates) ? result.candidates.slice(0, 16) : [],
            commandFromClassifier: safeCommandSummary(result.command)
        }
    });

    return {
        traceId,
        conversationId: String(conversationId || ''),
        userMessage: message,
        steps
    };
};

module.exports = {
    buildSuperAdminLifecycle
};
