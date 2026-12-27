/**
 * Detects “show all / sab / sary / sb” list requests so we do not treat them as name search or detail.
 */

const LIST_ALL_SINGLE = new Set(['all', 'sab', 'sb', 'sary', 'saare', 'saaray', 'saari', 'tamam', 'sabhi', 'sabhi', 'poora', 'pooray', 'complete', 'every', 'everything', 'full']);

const LIST_ALL_PHRASE =
    /^(?:(?:sab|saar?e|sary|tamam|sabhi|all)\s+(?:customer|customers|client|clients|buyer|buyers|supplier|suppliers|vendor|vendors|sale|sales|invoice|invoices|product|products|stock|item|items)|(?:customer|customers|client|clients|supplier|suppliers|sale|sales|product|products)\s+(?:sab|saar?e|sary|tamam|sabhi|all))$/i;

const isListAllQuery = (q = {}) => {
    if (q.listAll === true || q.all === true || String(q.scope || '').toLowerCase() === 'all') {
        return true;
    }
    const candidates = [q.search, q.entityName, q.q, q.query].filter((v) => v != null && String(v).trim());
    for (const raw of candidates) {
        const t = String(raw)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!t) continue;
        if (LIST_ALL_SINGLE.has(t)) return true;
        if (LIST_ALL_PHRASE.test(t)) return true;
        if (t === 'sb' || t === 'sab') return true;
    }
    return false;
};

/**
 * Force list intent and drop bogus name filters (e.g. search=sb for Urdu “sab”).
 */
const applyListAllIntent = (q = {}) => {
    if (!isListAllQuery(q)) return { ...q };
    const out = { ...q, intent: 'list' };
    delete out.search;
    delete out.entityName;
    delete out.entityId;
    delete out.customerId;
    delete out.supplierId;
    delete out.id;
    out.page = out.page != null ? out.page : 1;
    const lim = Number(out.limit);
    out.limit = Number.isFinite(lim) && lim > 0 ? Math.max(lim, 50) : 100;
    return out;
};

module.exports = {
    isListAllQuery,
    applyListAllIntent,
    LIST_ALL_SINGLE
};
