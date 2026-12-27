const config = require('../config/config');
const { runAiDomainQuery } = require('./ai-domain-query-service');
const { agentInternalGet } = require('../utils/agent-internal-http');

/**
 * Unified envelope for agent-triggered GETs (success or failure) for frontend transformers.
 */
const finalizeAgentApiResult = (httpResult, { actionId, resolvedPath }) => {
    const status = typeof httpResult.status === 'number' ? httpResult.status : 0;
    const ok = Boolean(httpResult.ok) && status >= 200 && status < 300;
    const rawBody = httpResult.data;
    return {
        ok,
        status,
        actionId: String(actionId || ''),
        resolvedPath: String(resolvedPath || ''),
        data: {
            payload: rawBody === undefined || rawBody === null ? null : rawBody
        }
    };
};

/**
 * Performs a whitelisted catalog GET against this same API, reusing the user's JWT.
 */
const performAgentCatalogGet = async ({ resolvedPath, query = {}, authorization, actionId = '' }) => {
    const path = String(resolvedPath || '').startsWith('/') ? resolvedPath : `/${resolvedPath}`;
    const meta = { actionId, resolvedPath: path };

    const httpResult = await agentInternalGet({
        path,
        params: query && typeof query === 'object' ? query : {},
        authorization
    });

    return finalizeAgentApiResult(httpResult, meta);
};

/**
 * Runs an AI domain query in-process (no HTTP hop to /api/ai/:domain/query).
 */
const performAgentDomainQuery = async ({ domainId, query = {}, authorization, user, actionId = '' }) => {
    const id = String(domainId || '')
        .trim()
        .toLowerCase();
    const routePrefix = config.server.route;
    const resolvedPath = `/${routePrefix}/ai/${id}/query`;
    const meta = { actionId: actionId || `domain:${id}`, resolvedPath };

    const result = await runAiDomainQuery({
        domainId: id,
        query: query && typeof query === 'object' ? query : {},
        authorization,
        user
    });

    return finalizeAgentApiResult(
        {
            ok: result.ok,
            status: typeof result.status === 'number' ? result.status : result.ok ? 200 : 502,
            data: result.data
        },
        meta
    );
};

/**
 * GET for a prepared agent command payload (domain query vs legacy catalog path).
 */
const performAgentGetForPreparedPayload = async ({ payload, authorization, user }) => {
    const pl = payload && typeof payload === 'object' ? payload : {};
    if (pl.mode === 'domain_query' && pl.domainId) {
        return performAgentDomainQuery({
            domainId: pl.domainId,
            query: pl.query || {},
            authorization,
            user,
            actionId: pl.actionId
        });
    }
    return performAgentCatalogGet({
        resolvedPath: pl.resolvedPath,
        query: pl.query || {},
        authorization,
        actionId: pl.actionId
    });
};

const { resolveInternalBaseUrl } = require('../utils/agent-internal-http-base');

module.exports = {
    performAgentCatalogGet,
    performAgentDomainQuery,
    performAgentGetForPreparedPayload,
    finalizeAgentApiResult,
    resolveInternalBaseUrl
};
