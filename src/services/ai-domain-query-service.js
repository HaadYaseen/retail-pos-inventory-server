const { AI_DOMAINS_BY_ID } = require('../config/ai-domain-query-registry');
const { normalizeAiDomainQueryInput, shapeQueryForDomain } = require('./ai-domain-query-normalize');
const { resolveEntitiesForDomainQuery } = require('./ai-domain-entity-resolve');
const { enrichDomainQueryResult } = require('./ai-domain-query-enrich');
const { applyListAllIntent, isListAllQuery } = require('./ai-domain-list-all-intent');
const { agentInternalGet } = require('../utils/agent-internal-http');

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

const fillPathTemplate = (template, pathParams = {}) => {
    let path = template;
    Object.entries(pathParams).forEach(([key, val]) => {
        if (val === undefined || val === null) return;
        path = path.split(`:${key}`).join(encodeURIComponent(String(val)));
    });
    if (path.includes(':')) {
        return { path: null, error: `Missing path parameter for ${path}` };
    }
    return { path, error: null };
};

/**
 * Map registry entry + incoming query to downstream path and axios params.
 */
const resolveDomainDownstream = (domainId, incoming = {}) => {
    const domain = AI_DOMAINS_BY_ID[domainId];
    if (!domain) {
        return { ok: false, status: 400, error: 'unknown_domain', message: `Unknown AI domain: ${domainId}` };
    }

    const intent = String(incoming.intent || 'list').toLowerCase();
    const sub = String(incoming.sub || incoming.resource || '').toLowerCase();

    /** Rich customer rows: totals, purchase counts (not bare paginated list). */
    const useCustomerPurchaseHistory =
        domainId === 'customers' && (intent === 'detail' || intent === 'list') && sub !== 'all_balances' && sub !== 'paginated';

    /** Rich supplier rows: payment summary with purchases/payments (not bare /supplier/all). */
    const useSupplierPaymentSummary =
        domainId === 'suppliers' && (intent === 'detail' || intent === 'list') && sub !== 'paginated';

    if (useSupplierPaymentSummary) {
        const search = String(incoming.entityName || incoming.search || '').trim();
        if (intent === 'detail' && (incoming.entityId || incoming.id)) {
            const id = incoming.entityId || incoming.id;
            const pathTemplate = domain.detailPath;
            const { path, error } = fillPathTemplate(pathTemplate, { id });
            if (error) return { ok: false, status: 400, error: 'path_error', message: error };
            return { ok: true, path, params: {} };
        }
        if (intent === 'detail' ? search || incoming.entityId : true) {
            const mapped = domain.listQueryMap({ ...incoming, search: search || incoming.entityName }, 'payment_summary') || {};
            const pathTemplate = domain.alternatePaths?.payment_summary;
            if (pathTemplate) {
                const { path, error } = fillPathTemplate(pathTemplate, mapped.pathParams || {});
                if (error) return { ok: false, status: 400, error: 'path_error', message: error };
                const omit = new Set(['pathKey', 'pathParams', 'intent', 'sub', 'resource', '__resolved', '__rangeNote']);
                const params = stripEmpty(Object.fromEntries(Object.entries(mapped).filter(([k]) => !omit.has(k))));
                return {
                    ok: true,
                    path,
                    params: {
                        ...params,
                        page: params.page || 1,
                        limit: params.limit || (intent === 'detail' ? 20 : Math.min(Number(params.limit) || 100, 100))
                    }
                };
            }
        }
    }

    if (useCustomerPurchaseHistory) {
        const search = String(incoming.entityName || incoming.search || '').trim();
        if (intent === 'detail' ? search || incoming.entityId : true) {
            const mapped = domain.listQueryMap({ ...incoming, search: search || incoming.entityName }, 'purchase_history') || {};
            const pathTemplate = domain.alternatePaths?.purchase_history;
            if (pathTemplate) {
                const { path, error } = fillPathTemplate(pathTemplate, mapped.pathParams || {});
                if (error) return { ok: false, status: 400, error: 'path_error', message: error };
                const omit = new Set(['pathKey', 'pathParams', 'intent', 'sub', 'resource', '__resolved', '__rangeNote']);
                const params = stripEmpty(Object.fromEntries(Object.entries(mapped).filter(([k]) => !omit.has(k))));
                const defaultLimit = intent === 'detail' ? 20 : Math.min(Number(params.limit) || 100, 100);
                return {
                    ok: true,
                    path,
                    params: {
                        ...params,
                        page: params.page || 1,
                        limit: params.limit || defaultLimit,
                        sortBy: params.sortBy || (intent === 'list' ? 'name' : 'totalSpent'),
                        sortOrder: params.sortOrder || (intent === 'list' ? 'asc' : 'desc')
                    }
                };
            }
        }
    }

    const idForDetail = incoming.id || incoming.entityId || incoming.conversationId || incoming[`${domain.detailIdParam || 'id'}`];

    if (intent === 'detail' && domain.detailPath && idForDetail) {
        const { path, error } = fillPathTemplate(domain.detailPath, { [domain.detailIdParam || 'id']: idForDetail });
        if (error) return { ok: false, status: 400, error: 'path_error', message: error };
        return { ok: true, path, params: {} };
    }

    const mapped = domain.listQueryMap(incoming, sub) || {};
    const pathParams = mapped.pathParams || {};

    let pathTemplate = domain.listPath;
    if (mapped.pathKey && domain.alternatePaths && domain.alternatePaths[mapped.pathKey]) {
        pathTemplate = domain.alternatePaths[mapped.pathKey];
    }

    const { path, error } = fillPathTemplate(pathTemplate, pathParams);
    if (error) return { ok: false, status: 400, error: 'path_error', message: error };

    const omit = new Set(['pathKey', 'pathParams', 'intent', 'sub', 'resource', '__resolved', '__rangeNote']);
    const params = stripEmpty(Object.fromEntries(Object.entries(mapped).filter(([k]) => !omit.has(k) && !pathParams[k])));

    return { ok: true, path, params };
};

/**
 * Server-side proxy through the live HTTP server (correct port + JWT).
 */
const proxyDownstreamGet = async ({ path, params, authorization }) => {
    return agentInternalGet({
        path: path.startsWith('/') ? path : `/${path}`,
        params: stripEmpty(params),
        authorization
    });
};

const runAiDomainQuery = async ({ domainId, query, authorization, user }) => {
    let shaped = applyListAllIntent(shapeQueryForDomain(domainId, normalizeAiDomainQueryInput(query)));

    const entityResult = await resolveEntitiesForDomainQuery(domainId, shaped, user);
    if (entityResult.error) {
        const code = entityResult.error.code || 'resolve_error';
        const status = code === 'ambiguous_customer' || code === 'ambiguous_supplier' ? 409 : code === 'customer_not_found' || code === 'supplier_not_found' ? 404 : 400;
        return {
            ok: false,
            status,
            domainId,
            resolvedPath: null,
            data: entityResult.error
        };
    }
    shaped = entityResult.query;
    if (entityResult.meta && Object.keys(entityResult.meta).length) {
        shaped = { ...shaped, __resolved: entityResult.meta };
    }

    const resolved = resolveDomainDownstream(domainId, shaped);
    if (!resolved.ok) {
        return {
            ok: false,
            status: resolved.status || 400,
            domainId,
            resolvedPath: null,
            data: { message: resolved.message, error: resolved.error }
        };
    }

    const params = stripEmpty(resolved.params);
    delete params.__resolved;

    const proxied = await proxyDownstreamGet({
        path: resolved.path,
        params,
        authorization
    });

    let result = {
        ok: proxied.ok,
        status: proxied.status,
        domainId,
        resolvedPath: resolved.path,
        data: proxied.data
    };

    if (proxied.ok) {
        result = await enrichDomainQueryResult({
            domainId,
            shaped,
            meta: entityResult.meta || {},
            primaryResult: result,
            authorization
        });
    }

    return result;
};

module.exports = {
    resolveDomainDownstream,
    runAiDomainQuery,
    proxyDownstreamGet,
    stripEmpty
};
