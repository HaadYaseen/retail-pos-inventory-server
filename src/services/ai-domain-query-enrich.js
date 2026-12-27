const { AI_DOMAIN_ENRICHMENT_PLANS } = require('../config/ai-domain-enrichment-plans');
const { agentInternalGet } = require('../utils/agent-internal-http');

const isObjectId = (s) => typeof s === 'string' && /^[a-fA-F0-9]{24}$/.test(s);

/** Peel axios/API envelope layers. */
const unwrapApiPayload = (raw) => {
    if (raw == null) return null;
    if (typeof raw !== 'object') return raw;
    if (raw.data !== undefined && (raw.message !== undefined || raw.status !== undefined || typeof raw.data === 'object')) {
        return raw.data;
    }
    return raw;
};

const firstId = (v) => {
    if (!v) return null;
    if (typeof v === 'string' && isObjectId(v)) return v;
    if (typeof v === 'object' && v._id) return String(v._id);
    return null;
};

/**
 * Build entity context for enrichment from primary response + query.
 */
const buildEnrichmentContext = (domainId, shaped, meta, primaryRaw) => {
    const intent = String(shaped.intent || 'list').toLowerCase();
    const body = unwrapApiPayload(primaryRaw);
    const ctx = {
        intent,
        sub: String(shaped.sub || '').toLowerCase(),
        entityId: shaped.entityId || shaped.id || null,
        entityName: shaped.entityName || meta?.resolvedCustomerName || meta?.resolvedSupplierName || shaped.search || ''
    };

    if (domainId === 'customers') {
        let customers = [];
        if (body && Array.isArray(body.customers)) customers = body.customers;
        else if (Array.isArray(body)) customers = body;

        let customer = null;
        if (ctx.entityId && customers.length) {
            customer = customers.find((c) => String(c._id) === String(ctx.entityId)) || null;
        }
        if (!customer && customers.length === 1) customer = customers[0];
        if (!customer && intent === 'detail' && customers.length > 0) customer = customers[0];

        if (customer) {
            ctx.customerId = String(customer._id);
            ctx.customerName = customer.name || ctx.entityName;
            ctx.customer = customer;
        } else if (ctx.entityId && isObjectId(String(ctx.entityId))) {
            ctx.customerId = String(ctx.entityId);
            ctx.customerName = ctx.entityName || meta?.resolvedCustomerName || '';
        }
        return ctx;
    }

    if (domainId === 'suppliers') {
        if (body && isPlainObject(body.supplier) && !Array.isArray(body.suppliers)) {
            const s = body.supplier;
            ctx.supplierId = String(s._id);
            ctx.supplierName = s.name || s.companyName || ctx.entityName;
            return ctx;
        }

        let suppliers = [];
        if (body && Array.isArray(body.suppliers)) suppliers = body.suppliers;
        else if (Array.isArray(body)) suppliers = body;

        let supplierRow = null;
        if (ctx.entityId && suppliers.length) {
            supplierRow =
                suppliers.find((row) => {
                    const id = firstId(row?.supplier) || firstId(row);
                    return id && String(id) === String(ctx.entityId);
                }) || null;
        }
        if (!supplierRow && suppliers.length === 1) supplierRow = suppliers[0];
        if (!supplierRow && intent === 'detail' && suppliers.length > 0) supplierRow = suppliers[0];

        if (supplierRow) {
            const s = supplierRow.supplier || supplierRow;
            ctx.supplierId = String(s._id);
            ctx.supplierName = s.name || s.companyName || ctx.entityName;
        } else if (ctx.entityId && isObjectId(String(ctx.entityId))) {
            ctx.supplierId = String(ctx.entityId);
            ctx.supplierName = ctx.entityName || meta?.resolvedSupplierName || '';
        }
        return ctx;
    }

    if (domainId === 'sales') {
        const sale = unwrapApiPayload(body);
        const id = firstId(sale) || (shaped.id && isObjectId(String(shaped.id)) ? String(shaped.id) : null) || ctx.entityId;
        if (id) {
            ctx.saleId = String(id);
            ctx.customerId = firstId(sale?.customer);
        }
        return ctx;
    }

    if (domainId === 'products') {
        const row = unwrapApiPayload(body);
        ctx.productId =
            (shaped.productId && isObjectId(String(shaped.productId)) ? String(shaped.productId) : null) ||
            firstId(row) ||
            (ctx.entityId && isObjectId(String(ctx.entityId)) ? String(ctx.entityId) : null);
        ctx.barcode = shaped.barcode || row?.barcode || null;
        return ctx;
    }

    if (domainId === 'customer_payments') {
        const id = ctx.entityId || firstId(body) || (body?.customer && firstId(body.customer)) || (Array.isArray(body?.data) && body.data[0] && firstId(body.data[0]));
        if (id && isObjectId(String(id))) {
            ctx.customerId = String(id);
            ctx.customerName = ctx.entityName || meta?.resolvedCustomerName || '';
        }
        return ctx;
    }

    if (domainId === 'supplier_payments') {
        const id = ctx.entityId || firstId(body);
        if (id && isObjectId(String(id))) {
            ctx.supplierId = String(id);
            ctx.supplierName = ctx.entityName || meta?.resolvedSupplierName || '';
        }
        return ctx;
    }

    if (domainId === 'inventory') {
        ctx.barcode = shaped.barcode || body?.barcode || null;
        if (!ctx.barcode && body && typeof body === 'object') {
            const inv = body.inventory || body.stock || body;
            ctx.barcode = inv?.barcode || inv?.variant?.barcode || null;
        }
        return ctx;
    }

    if (domainId === 'transfers') {
        const id = firstId(body) || (ctx.entityId && isObjectId(String(ctx.entityId)) ? String(ctx.entityId) : null);
        if (id) ctx.transferId = String(id);
        return ctx;
    }

    if (domainId === 'expenses') {
        const id = firstId(body) || (ctx.entityId && isObjectId(String(ctx.entityId)) ? String(ctx.entityId) : null);
        if (id) ctx.expenseId = String(id);
        return ctx;
    }

    return ctx;
};

const shouldEnrich = (domainId, shaped, ctx) => {
    const intent = String(shaped.intent || 'list').toLowerCase();
    const plan = AI_DOMAIN_ENRICHMENT_PLANS[domainId];
    if (!plan) return false;

    if (intent === 'detail' && ctx.customerId) return true;
    if (intent === 'detail' && ctx.supplierId) return true;

    if (domainId === 'customers' && ctx.customerId && (shaped.entityName || shaped.search)) return true;
    if (domainId === 'suppliers' && ctx.supplierId && (shaped.entityName || shaped.search)) return true;
    if (domainId === 'inventory' && ctx.barcode) return true;
    if (domainId === 'products' && (ctx.productId || ctx.barcode)) return true;

    return false;
};

const runEnrichmentFetches = async ({ domainId, ctx, authorization }) => {
    const planFn = AI_DOMAIN_ENRICHMENT_PLANS[domainId];
    if (!planFn) return null;

    const requests = planFn(ctx).filter((r) => r.path);
    if (!requests.length) return null;

    const results = await Promise.all(
        requests.map(async ({ key, path, params }) => {
            const res = await agentInternalGet({ path, params: params || {}, authorization });
            return {
                key,
                path,
                ok: res.ok,
                status: res.status,
                data: res.ok ? unwrapApiPayload(res.data) : res.data
            };
        })
    );

    const related = {};
    results.forEach((r) => {
        if (r.ok) {
            related[r.key] = unwrapApiPayload(r.data);
        } else {
            related[r.key] = {
                ok: false,
                message: (r.data && typeof r.data === 'object' && r.data.message && String(r.data.message)) || `Request failed (HTTP ${r.status || 0})`
            };
        }
    });
    return related;
};

/**
 * Attach related.* to the primary API payload (preserves existing list/detail shape).
 */
const mergeEnrichmentIntoPrimary = (primaryRaw, related) => {
    if (!related || !Object.keys(related).length) return primaryRaw;

    const inner = unwrapApiPayload(primaryRaw);
    const mergedInner = isPlainObject(inner) ? { ...inner, related } : { value: inner, related };

    if (primaryRaw && typeof primaryRaw === 'object' && primaryRaw.data !== undefined && primaryRaw.message !== undefined) {
        return {
            ...primaryRaw,
            data: mergedInner,
            message: primaryRaw.message || 'OK'
        };
    }

    if (primaryRaw && typeof primaryRaw === 'object' && primaryRaw.data !== undefined && typeof primaryRaw.data === 'object') {
        return {
            ...primaryRaw,
            data: mergedInner
        };
    }

    return mergedInner;
};

const isPlainObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

const enrichDomainQueryResult = async ({ domainId, shaped, meta, primaryResult, authorization }) => {
    if (!primaryResult?.ok || primaryResult.data == null) return primaryResult;

    const ctx = buildEnrichmentContext(domainId, shaped, meta || {}, primaryResult.data);
    if (!shouldEnrich(domainId, shaped, ctx)) return primaryResult;

    const related = await runEnrichmentFetches({ domainId, ctx, authorization });
    if (!related) return primaryResult;

    return {
        ...primaryResult,
        data: mergeEnrichmentIntoPrimary(primaryResult.data, related),
        enriched: true
    };
};

module.exports = {
    enrichDomainQueryResult,
    buildEnrichmentContext,
    unwrapApiPayload,
    mergeEnrichmentIntoPrimary
};
