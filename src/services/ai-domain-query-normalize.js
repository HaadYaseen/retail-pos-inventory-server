/**
 * Normalizes AI domain query params: date presets, relative ranges, aliases, per-domain API shapes.
 */

const toYmd = (d) => {
    const x = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(x.getTime())) return null;
    return x.toISOString().slice(0, 10);
};

const parseLastRangeToken = (str) => {
    if (!str || typeof str !== 'string') return null;
    const m = String(str)
        .trim()
        .toLowerCase()
        .match(/^last[_\s]?(\d+)[_\s]?(minute|minutes|hour|hours|day|days|week|weeks|month|months|year|years)s?$/i);
    if (!m) return null;
    return { amount: parseInt(m[1], 10), unit: m[2].toLowerCase().replace(/s$/, '') };
};

const applyLastAmountUnit = (amount, unit, now = new Date()) => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n < 1) return {};
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    const u = String(unit || '').toLowerCase().replace(/s$/, '');
    if (u === 'minute' || u === 'hour') {
        return {
            startDate: toYmd(now),
            endDate: toYmd(now),
            timeFrame: 'custom',
            __rangeNote: 'Sub-day windows map to calendar day bounds for date-only APIs.'
        };
    }
    const start = new Date(now);
    if (u === 'day') start.setDate(start.getDate() - n);
    else if (u === 'week') start.setDate(start.getDate() - n * 7);
    else if (u === 'month') start.setMonth(start.getMonth() - n);
    else if (u === 'year') start.setFullYear(start.getFullYear() - n);
    else return {};
    return { startDate: toYmd(start), endDate: toYmd(end), timeFrame: 'custom' };
};

const applyPreset = (preset, now = new Date()) => {
    const p = String(preset || '').toLowerCase().replace(/-/g, '_');
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();

    switch (p) {
        case 'today':
            return { startDate: toYmd(now), endDate: toYmd(now), timeFrame: 'today' };
        case 'yesterday': {
            const yest = new Date(now);
            yest.setDate(d - 1);
            return { startDate: toYmd(yest), endDate: toYmd(yest), timeFrame: 'custom' };
        }
        case 'this_week': {
            const day = now.getDay();
            const diffToMonday = (day === 0 ? -6 : 1) - day;
            const start = new Date(y, m, d + diffToMonday);
            return { startDate: toYmd(start), endDate: toYmd(now), timeFrame: 'custom' };
        }
        case 'last_week': {
            const day = now.getDay();
            const diffToMonday = (day === 0 ? -6 : 1) - day;
            const thisMon = new Date(y, m, d + diffToMonday);
            const lastSun = new Date(thisMon);
            lastSun.setDate(thisMon.getDate() - 1);
            const lastMon = new Date(lastSun);
            lastMon.setDate(lastSun.getDate() - 6);
            return { startDate: toYmd(lastMon), endDate: toYmd(lastSun), timeFrame: 'custom' };
        }
        case 'this_month':
            return {
                startDate: toYmd(new Date(y, m, 1)),
                endDate: toYmd(new Date(y, m + 1, 0)),
                timeFrame: 'custom'
            };
        case 'last_month': {
            const start = new Date(y, m - 1, 1);
            const end = new Date(y, m, 0);
            return { startDate: toYmd(start), endDate: toYmd(end), timeFrame: 'custom' };
        }
        case 'this_year':
            return { startDate: toYmd(new Date(y, 0, 1)), endDate: toYmd(new Date(y, 11, 31)), timeFrame: 'custom' };
        case 'last_7_days':
        case 'last7days':
            return applyLastAmountUnit(7, 'day', now);
        case 'last_30_days':
        case 'last30days':
            return applyLastAmountUnit(30, 'day', now);
        case 'last_90_days':
        case 'last90days':
            return applyLastAmountUnit(90, 'day', now);
        default:
            return {};
    }
};

const coerceScalar = (v) => {
    if (v === undefined || v === null || v === '') return v;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) return Number(v.trim());
    return v;
};

/** Flatten express req.query into normalized object (copy + coerce numbers). */
const normalizeAiDomainQueryInput = (raw = {}) => {
    const q = {};
    Object.entries(raw).forEach(([k, v]) => {
        if (v === undefined || v === null || v === '') return;
        const key = String(k).trim();
        if (Array.isArray(v)) {
            q[key] = v[0];
        } else {
            q[key] = coerceScalar(v);
        }
    });

    if (q.from && !q.dateFrom) q.dateFrom = q.from;
    if (q.to && !q.dateTo) q.dateTo = q.to;

    if (q.range && typeof q.range === 'string') {
        const parsed = parseLastRangeToken(q.range);
        if (parsed) {
            q.lastAmount = parsed.amount;
            q.lastUnit = parsed.unit;
        } else {
            q.preset = q.preset || q.range;
        }
    }

    if (q.preset) {
        Object.assign(q, applyPreset(q.preset, new Date()));
    }

    if (q.lastAmount != null && q.lastUnit) {
        Object.assign(q, applyLastAmountUnit(q.lastAmount, q.lastUnit, new Date()));
    }

    if ((q.dateFrom || q.dateTo) && !q.startDate && !q.endDate) {
        if (q.dateFrom) q.startDate = q.dateFrom;
        if (q.dateTo) q.endDate = q.dateTo;
    }

    return q;
};

/** Map normalized generic keys to what each downstream GET expects. */
const shapeQueryForDomain = (domainId, q) => {
    const out = { ...q };
    delete out.from;
    delete out.to;
    delete out.range;
    delete out.preset;
    delete out.lastAmount;
    delete out.lastUnit;
    delete out.__rangeNote;

    const df = out.dateFrom || out.startDate;
    const dt = out.dateTo || out.endDate;

    if (domainId === 'sales') {
        if (df || dt) {
            out.startDate = df || out.startDate;
            out.endDate = dt || out.endDate;
            out.timeFrame = out.timeFrame && out.timeFrame !== 'custom' ? out.timeFrame : 'custom';
        }
        delete out.dateFrom;
        delete out.dateTo;
    }

    if (domainId === 'customer_payments' || domainId === 'supplier_payments') {
        const sub = String(out.sub || '').toLowerCase();
        if (sub === 'ledger' || sub === 'history') {
            if (df) {
                out.from = df;
                out.startDate = df;
            }
            if (dt) {
                out.to = dt;
                out.endDate = dt;
            }
        }
    }

    if (domainId === 'transfers' || domainId === 'expenses') {
        const dfR = out.dateFrom || out.startDate;
        const dtR = out.dateTo || out.endDate;
        delete out.dateFrom;
        delete out.dateTo;
        delete out.startDate;
        delete out.endDate;
        if (!out.timeFrame && dfR && dtR) {
            const a = new Date(dfR);
            const b = new Date(dtR);
            const days = Math.max(1, Math.round((b - a) / (86400000)));
            if (days <= 2) out.timeFrame = 'daily';
            else if (days <= 31) out.timeFrame = 'monthly';
            else out.timeFrame = 'annual';
        }
    }

    if (domainId === 'audit') {
        if (out.saleId && !out.sale) out.sale = out.saleId;
        if (df) out.startDate = df;
        if (dt) out.endDate = dt;
    }

    if (domainId === 'customer_accounting' || domainId === 'supplier_accounting') {
        if (df) out.startDate = out.startDate || df;
        if (dt) out.endDate = out.endDate || dt;
    }

    if (domainId === 'salesman' && String(out.sub || '').toLowerCase() === 'performance') {
        if (df || dt) {
            const days = df && dt ? Math.max(1, Math.round((new Date(dt) - new Date(df)) / 86400000)) : 7;
            if (days <= 10) out.timeFrame = 'weekly';
            else if (days <= 45) out.timeFrame = 'monthly';
            else out.timeFrame = 'annual';
        }
        if (out.entityName && !out.search) out.search = out.entityName;
        delete out.dateFrom;
        delete out.dateTo;
        delete out.startDate;
        delete out.endDate;
    }

    return out;
};

module.exports = {
    normalizeAiDomainQueryInput,
    shapeQueryForDomain,
    applyPreset,
    applyLastAmountUnit,
    toYmd
};
