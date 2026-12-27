/**
 * Builds a small JSON string for LLM grounding: API envelope + summary + a few sample rows.
 * Avoids sending full catalog payloads (token/cost).
 */

const META_KEYS = ['total', 'totalCount', 'count', 'page', 'limit', 'pages', 'message', 'status', 'success'];

const DEFAULTS = {
    maxSampleRows: 3,
    maxJsonChars: 12000,
    maxStringPerField: 200,
    maxKeysPerRow: 24
};

const { sanitizeRecordForDisplay, shouldExposeField } = require('../utils/ai-response-field-filter');

const isPlainObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);

const pickScalars = (obj, keys) => {
    const o = {};
    if (!isPlainObject(obj)) return o;
    for (const k of keys) {
        if (!(k in obj) || obj[k] == null) continue;
        const t = typeof obj[k];
        if (t === 'string' || t === 'number' || t === 'boolean') o[k] = obj[k];
    }
    return o;
};

const thinRow = (row, { maxStringPerField, maxKeysPerRow }) => {
    if (!isPlainObject(row)) return row;
    const slim = sanitizeRecordForDisplay(row);
    const out = {};
    let n = 0;
    for (const [k, v] of Object.entries(slim)) {
        if (!shouldExposeField(k, v)) continue;
        if (n >= maxKeysPerRow) {
            out._omittedFields = true;
            break;
        }
        if (v == null || typeof v === 'number' || typeof v === 'boolean') {
            out[k] = v;
        } else if (typeof v === 'string') {
            out[k] = v.length > maxStringPerField ? `${v.slice(0, maxStringPerField)}…` : v;
        } else if (Array.isArray(v)) {
            out[k] = `[array:${v.length}]`;
        } else {
            out[k] = String(v).slice(0, maxStringPerField);
        }
        n += 1;
    }
    return out;
};

const extractRecordsAndSummary = (payload) => {
    const summary = {};
    if (payload == null) {
        return { records: [], summary: { note: 'no_payload' } };
    }
    if (Array.isArray(payload)) {
        return { records: payload, summary: { rowCountInResponse: payload.length } };
    }
    if (!isPlainObject(payload)) {
        return { records: [], summary: { valueType: typeof payload } };
    }

    Object.assign(summary, pickScalars(payload, META_KEYS));

    let records = [];

    if (Array.isArray(payload.data)) {
        records = payload.data;
    } else if (isPlainObject(payload.data)) {
        Object.assign(summary, pickScalars(payload.data, META_KEYS));
        if (Array.isArray(payload.data.data)) {
            records = payload.data.data;
        } else {
            for (const val of Object.values(payload.data)) {
                if (Array.isArray(val) && val.length > 0 && isPlainObject(val[0])) {
                    records = val;
                    break;
                }
            }
        }
    }

    if (records.length === 0) {
        for (const val of Object.values(payload)) {
            if (Array.isArray(val) && val.length > 0 && isPlainObject(val[0])) {
                records = val;
                break;
            }
        }
    }

    const totalInPayload = records.length;
    summary.rowCountInResponse = totalInPayload;
    if (summary.total == null && summary.totalCount == null && summary.count == null && totalInPayload === 0) {
        summary.note = 'empty_or_non_tabular';
    }

    return { records, summary };
};

/**
 * @param {object} agentApiResult - envelope from finalizeAgentApiResult
 * @param {object} [options]
 * @returns {string} JSON string capped for prompt injection
 */
const buildCompactGroundingJson = (agentApiResult, options = {}) => {
    const maxSampleRows = options.maxSampleRows ?? DEFAULTS.maxSampleRows;
    const maxJsonChars = options.maxJsonChars ?? DEFAULTS.maxJsonChars;
    const maxStringPerField = options.maxStringPerField ?? DEFAULTS.maxStringPerField;
    const maxKeysPerRow = options.maxKeysPerRow ?? DEFAULTS.maxKeysPerRow;

    const ok = Boolean(agentApiResult?.ok);
    const status = typeof agentApiResult?.status === 'number' ? agentApiResult.status : 0;
    const actionId = String(agentApiResult?.actionId || '');
    const resolvedPath = String(agentApiResult?.resolvedPath || '');
    const payload = agentApiResult?.data?.payload;

    const { records, summary } = extractRecordsAndSummary(payload);
    const totalRows = records.length;
    let sampleSize = Math.min(maxSampleRows, totalRows);
    let sampleRecords = records.slice(0, sampleSize).map((r) => thinRow(r, { maxStringPerField, maxKeysPerRow }));

    const compact = {
        api: { ok, status, actionId, resolvedPath },
        summary: {
            ...summary,
            sampleRowCount: sampleRecords.length,
            totalRowsInPayload: totalRows,
            ...(totalRows > sampleRecords.length ? { truncated: true, omittedRowCount: totalRows - sampleRecords.length } : {})
        },
        sampleRecords,
        _groundingNote:
            'Use summary for counts/totals and list size. sampleRecords are examples only; do not invent rows beyond what summary implies.'
    };

    let text = JSON.stringify(compact);
    if (text.length > maxJsonChars) {
        sampleRecords = records.slice(0, 1).map((r) => thinRow(r, { maxStringPerField: 120, maxKeysPerRow: 16 }));
        compact.sampleRecords = sampleRecords;
        compact.summary.sampleRowCount = sampleRecords.length;
        compact.summary.truncated = totalRows > sampleRecords.length;
        compact.summary.omittedRowCount = Math.max(0, totalRows - sampleRecords.length);
        text = JSON.stringify(compact);
    }
    if (text.length > maxJsonChars) {
        text = `${text.slice(0, maxJsonChars)}…`;
    }
    return text;
};

module.exports = {
    buildCompactGroundingJson
};
