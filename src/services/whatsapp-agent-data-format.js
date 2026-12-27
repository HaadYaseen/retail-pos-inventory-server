/**
 * WhatsApp message transformer: API / structured data → readable chat text.
 * Tabular lists use plain pipe-aligned text (no ``` fences — those break recipient decrypt retries).
 *
 * WhatsApp formatting:
 *   *bold*     _italic_     ~strike~
 */

const {
    isMongoObjectId,
    shouldExposeField,
    sanitizeRecordForDisplay,
    deepStripIds
} = require('../utils/ai-response-field-filter');

const DEFAULT_MAX_CHARS = 3800;
const MAX_LIST_ITEMS = 15;
const MAX_TABLE_ROWS = 15;
const MAX_TABLE_COLS = 4;
const MAX_KEYS_PER_RECORD = 8;
const MAX_VALUE_LEN = 120;
const MAX_MONO_BLOCK_LEN = 72;
const MAX_COL_WIDTH = 20;
const MAX_LINE_WIDTH = 44;
const MIN_COL_WIDTH = 3;
const WA_CHUNK_CHARS = 3200;

const PRIMARY_ARRAY_KEYS = [
    'customers',
    'suppliers',
    'sales',
    'purchases',
    'products',
    'items',
    'payments',
    'returns',
    'records',
    'data',
    'rows',
    'list',
    'results',
    'docs',
    'documents',
    'orders',
    'inventory',
    'variants',
    'transfers',
    'expenses'
];

const CHILD_ARRAY_KEYS = [
    'sales',
    'purchases',
    'payments',
    'returns',
    'saleLines',
    'items',
    'credits',
    'debts',
    'appliedCredits',
    'variants'
];

const CHILD_SECTION_TITLES = {
    sales: 'Sales & invoices',
    purchases: 'Purchases',
    payments: 'Payments',
    returns: 'Returns',
    saleLines: 'Line items',
    items: 'Items',
    credits: 'Credits',
    debts: 'Debts',
    appliedCredits: 'Applied credits',
    variants: 'Variants'
};

/** @param {any} agentApiResult */
function unwrapPayload(agentApiResult) {
    if (!agentApiResult || !agentApiResult.data) return null;
    return agentApiResult.data.payload;
}

function isPlainObject(v) {
    return v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);
}

function findArrayInObject(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    for (const key of PRIMARY_ARRAY_KEYS) {
        const v = body[key];
        if (Array.isArray(v) && v.length) return { key, rows: v };
    }
    const inner = body.data;
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
        for (const key of PRIMARY_ARRAY_KEYS) {
            const v = inner[key];
            if (Array.isArray(v) && v.length) return { key, rows: v };
        }
    }
    for (const [key, v] of Object.entries(body)) {
        if (Array.isArray(v) && v.length && v.every(isPlainObject)) return { key, rows: v };
    }
    return null;
}

function collectArrayFromApiBody(body) {
    if (body == null) return null;
    if (Array.isArray(body)) return { key: null, rows: body };
    return findArrayInObject(body);
}

function humanizeKey(key) {
    return String(key)
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .trim()
        .replace(/^\w/, (c) => c.toUpperCase());
}

function sanitizeForWhatsAppValue(raw) {
    if (raw == null) return '';
    let s = typeof raw === 'string' ? raw : String(raw);
    s = s.replace(/\r\n/g, '\n').replace(/\n+/g, ' ');
    s = s.replace(/\*/g, '×').replace(/_/g, '﹍').replace(/~/g, '').replace(/```/g, '″″″');
    s = s.replace(/\|/g, '¦');
    s = s.trim();
    if (s.length > MAX_VALUE_LEN) s = `${s.slice(0, MAX_VALUE_LEN - 1)}…`;
    return s;
}

function sanitizeMonoContent(raw) {
    return String(raw ?? '')
        .replace(/```/g, '')
        .replace(/\r\n/g, '\n')
        .trim()
        .slice(0, MAX_MONO_BLOCK_LEN);
}

function waBold(text) {
    return `*${sanitizeForWhatsAppValue(text)}*`;
}

function waItalic(text) {
    return `_${sanitizeForWhatsAppValue(text)}_`;
}

function waMonospaceBlock(text) {
    const inner = sanitizeMonoContent(text);
    if (!inner) return '';
    return inner;
}

function waTableBlock(tableText) {
    return String(tableText || '')
        .replace(/```/g, '')
        .trim();
}

function stringifyScalar(v) {
    if (v == null) return '';
    if (isMongoObjectId(v)) return '';
    if (typeof v === 'number' || typeof v === 'boolean') return sanitizeForWhatsAppValue(String(v));
    if (v instanceof Date) return sanitizeForWhatsAppValue(v.toISOString().slice(0, 16).replace('T', ' '));
    if (Array.isArray(v)) {
        if (v.length === 0) return '';
        const allPrimitive = v.every((x) => x == null || ['string', 'number', 'boolean'].includes(typeof x));
        if (allPrimitive) {
            return sanitizeForWhatsAppValue(
                v
                    .map((x) => (x == null || isMongoObjectId(x) ? '' : String(x)))
                    .filter(Boolean)
                    .join(', ')
            );
        }
        return `${v.length} items`;
    }
    if (typeof v === 'object') {
        const name = v.name ?? v.companyName ?? v.title ?? v.label ?? v.customSaleId ?? v.referenceNumber;
        if (name != null && !isMongoObjectId(name)) return sanitizeForWhatsAppValue(String(name));
        return '';
    }
    if (typeof v === 'string' && isMongoObjectId(v)) return '';
    return sanitizeForWhatsAppValue(v);
}

/** Unwrap `{ customer, summary }` / `{ supplier, summary }` payment-summary rows. */
function normalizeListRow(row) {
    if (!isPlainObject(row)) return row;
    if (isPlainObject(row.customer)) {
        const c = row.customer;
        const summary = isPlainObject(row.summary) ? row.summary : {};
        return {
            ...c,
            ...summary,
            customerName: c.name || summary.customerName,
            sales: row.sales,
            payments: row.payments,
            returns: row.returns,
            credits: row.credits,
            debts: row.debts
        };
    }
    if (isPlainObject(row.supplier)) {
        const s = row.supplier;
        const summary = isPlainObject(row.summary) ? row.summary : {};
        return {
            ...s,
            ...summary,
            supplierName: s.name || s.companyName || summary.supplierName,
            purchases: row.purchases,
            payments: row.payments,
            returns: row.returns,
            appliedCredits: row.appliedCredits
        };
    }
    return row;
}

function slimRowForTable(row) {
    if (!isPlainObject(row)) return row;
    const out = sanitizeRecordForDisplay(row);
    for (const k of CHILD_ARRAY_KEYS) delete out[k];
    return out;
}

function columnLooksLikeHiddenId(rows, key) {
    const samples = rows.slice(0, 12).map((r) => cellValue(r, key)).filter(Boolean);
    if (!samples.length) return true;
    return samples.every((v) => isMongoObjectId(v) || /^[a-f0-9]{8,24}$/i.test(String(v)));
}

function cellValue(row, key) {
    if (!isPlainObject(row)) return '';
    return stringifyScalar(row[key]);
}

/**
 * @param {Record<string, unknown>[]} rows
 * @returns {string[]}
 */
function pickTableColumns(rows) {
    const allSlim = rows.map((row) => slimRowForTable(normalizeListRow(row))).filter(isPlainObject);
    const scores = new Map();
    for (const slim of allSlim) {
        for (const [k, v] of Object.entries(slim)) {
            if (!shouldExposeField(k, v)) continue;
            if (v != null && typeof v === 'object' && !Array.isArray(v)) continue;
            if (Array.isArray(v)) continue;
            if (columnLooksLikeHiddenId(allSlim, k)) continue;
            const lk = k.toLowerCase();
            let score = scores.get(k) || 0;
            score += 1;
            if (/name|title|label|company/i.test(lk)) score += 10;
            if (/customername|suppliername|salesmanname|locationname/i.test(lk)) score += 9;
            if (/customsaleid|referencenumber|paymentnumber|barcode/i.test(lk)) score += 8;
            if (/phone|email|status|amount|total|balance|paid|due|qty|quantity|price|date/i.test(lk)) score += 6;
            if (lk === 'customer' || lk === 'supplier' || lk === 'salesman') score -= 20;
            if (/^id$|_id$/i.test(lk)) score -= 50;
            if (v != null && String(v).length > 0) score += 2;
            scores.set(k, score);
        }
    }
    const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
    const cols = [];
    for (const [k] of sorted) {
        if (k === 'customerName' && cols.includes('name')) continue;
        if (k === 'name' && cols.includes('customerName')) continue;
        if (k === 'supplierName' && (cols.includes('name') || cols.includes('companyName'))) continue;
        if (columnLooksLikeHiddenId(allSlim, k)) continue;
        cols.push(k);
        if (cols.length >= MAX_TABLE_COLS) break;
    }
    return cols;
}

function wrapTextToWidth(text, width) {
    const t = sanitizeForWhatsAppValue(text);
    if (!t) return [''];
    if (width < 1) return [t.slice(0, MAX_COL_WIDTH)];
    if (t.length <= width) return [t];
    if (!t.includes(' ')) {
        return [t.length > width ? `${t.slice(0, width - 1)}…` : t];
    }

    const lines = [];
    let rest = t;
    while (rest.length > width) {
        let breakAt = rest.lastIndexOf(' ', width);
        if (breakAt <= 0) breakAt = width;
        const chunk = rest.slice(0, breakAt).trim();
        lines.push(chunk || rest.slice(0, width));
        rest = rest.slice(breakAt).trim();
        if (lines.length > 4) break;
    }
    if (rest) lines.push(rest);
    return lines.length ? lines : [''];
}

function padCell(text, width) {
    const s = String(text ?? '');
    if (s.length >= width) return s;
    return s + ' '.repeat(width - s.length);
}

/**
 * Build pipe-aligned table with dynamic column widths and multi-line cells.
 * @param {string[]} headers - display labels
 * @param {string[][]} rows - cell strings per row
 */
function lineWidthForWidths(widths) {
    return widths.reduce((a, b) => a + b, 0) + Math.max(0, widths.length - 1) * 3;
}

function buildAlignedTable(headers, rows) {
    if (!headers.length) return '';

    let h = [...headers];
    let r = rows.map((row) => [...row]);

    while (h.length > 1) {
        const colCount = h.length;
        const widths = h.map((hdr) => Math.max(MIN_COL_WIDTH, Math.min(hdr.length, MAX_COL_WIDTH)));
        for (const cells of r) {
            for (let c = 0; c < colCount; c++) {
                const raw = sanitizeForWhatsAppValue(cells[c] ?? '');
                if (!raw) continue;
                widths[c] = Math.max(widths[c], Math.min(raw.length, MAX_COL_WIDTH));
            }
        }
        if (lineWidthForWidths(widths) <= MAX_LINE_WIDTH) {
            const rowCellLines = r.map((cells) => cells.map((cell, i) => wrapTextToWidth(cell, widths[i])));
            const headerLine = h.map((hdr, i) => padCell(hdr, widths[i])).join(' | ');
            const sepLine = widths.map((w) => '-'.repeat(w)).join(' | ');
            const out = [headerLine, sepLine];
            for (const cellLines of rowCellLines) {
                const lineCount = Math.max(...cellLines.map((cl) => cl.length), 1);
                for (let L = 0; L < lineCount; L++) {
                    out.push(
                        widths
                            .map((w, i) => padCell((cellLines[i] && cellLines[i][L]) || '', w))
                            .join(' | ')
                    );
                }
            }
            return out.join('\n');
        }
        h = h.slice(0, -1);
        r = r.map((row) => row.slice(0, -1));
    }

    if (!h.length) return '';
    const widths = [Math.min(MAX_COL_WIDTH, Math.max(h[0].length, ...(r.map((row) => String(row[0] || '').length))))];
    const rowCellLines = r.map((row) => [wrapTextToWidth(row[0], widths[0])]);
    const out = [padCell(h[0], widths[0]), '-'.repeat(widths[0])];
    for (const cellLines of rowCellLines) {
        for (let L = 0; L < cellLines[0].length; L++) {
            out.push(padCell(cellLines[0][L] || '', widths[0]));
        }
    }
    return out.join('\n');
}

function formatObjectsAsTable(rawRows, opts = {}) {
    const maxRows = opts.maxRows ?? MAX_TABLE_ROWS;
    const normalized = rawRows.map(normalizeListRow).filter(isPlainObject);
    if (!normalized.length) return '';

    const slimmed = normalized.map(slimRowForTable);
    const columns = pickTableColumns(slimmed);
    if (!columns.length) return '';

    const headers = columns.map(humanizeKey);
    const shown = slimmed.slice(0, maxRows);
    const tableRows = shown.map((row) => columns.map((col) => cellValue(row, col)));

    let table = buildAlignedTable(headers, tableRows);
    if (normalized.length > maxRows) {
        table += `\n… +${normalized.length - maxRows} more`;
    }
    return table;
}

function flattenChildRows(parentRows, childKey, parentLabelKey) {
    const out = [];
    for (const raw of parentRows) {
        const row = normalizeListRow(raw);
        if (!isPlainObject(row)) continue;
        const children = row[childKey];
        if (!Array.isArray(children)) continue;
        const parentLabel =
            stringifyScalar(row[parentLabelKey]) ||
            stringifyScalar(row.name) ||
            stringifyScalar(row.companyName) ||
            '—';
        for (const child of children) {
            if (!isPlainObject(child)) continue;
            out.push({
                ...child,
                [parentLabelKey]: parentLabel
            });
            if (out.length >= MAX_TABLE_ROWS * 3) return out;
        }
    }
    return out;
}

function formatApiBodyAsWhatsAppTables(body, maxChars) {
    const collected = collectArrayFromApiBody(body);
    const parts = [];

    if (collected && collected.rows.length) {
        const mainTable = formatObjectsAsTable(collected.rows);
        if (mainTable) parts.push(mainTable);

        for (const childKey of CHILD_ARRAY_KEYS) {
            const labelKey =
                childKey === 'purchases' || childKey === 'appliedCredits' ? 'supplierName' : 'customerName';
            const flat = flattenChildRows(collected.rows, childKey, labelKey);
            if (!flat.length) continue;
            const childTable = formatObjectsAsTable(flat, { maxRows: MAX_TABLE_ROWS });
            if (!childTable) continue;
            const title = CHILD_SECTION_TITLES[childKey] || humanizeKey(childKey);
            parts.push(`${title}\n${childTable}`);
        }
    } else if (isPlainObject(body) && (isPlainObject(body.supplier) || isPlainObject(body.customer))) {
        const single = normalizeListRow(body);
        const mainTable = formatObjectsAsTable([single]);
        if (mainTable) parts.push(mainTable);
        for (const childKey of CHILD_ARRAY_KEYS) {
            const arr = single[childKey];
            if (!Array.isArray(arr) || !arr.length) continue;
            const labelKey =
                childKey === 'purchases' || childKey === 'appliedCredits' ? 'supplierName' : 'customerName';
            const parentLabel = stringifyScalar(single[labelKey] || single.name || single.companyName);
            const flat = arr.filter(isPlainObject).map((c) => ({ ...c, [labelKey]: parentLabel }));
            const childTable = formatObjectsAsTable(flat);
            if (childTable) {
                parts.push(`${CHILD_SECTION_TITLES[childKey] || humanizeKey(childKey)}\n${childTable}`);
            }
        }
    }

    if (!parts.length) return '';

    const blocks = parts.map((p) => {
        const lines = p.split('\n');
        const title = lines.length > 1 && !lines[0].includes('|') ? lines[0] : null;
        const tablePart = title ? lines.slice(1).join('\n') : p;
        return title ? `${waBold(title)}\n${waTableBlock(tablePart)}` : waTableBlock(tablePart);
    });

    return blocks.join('\n\n').slice(0, maxChars);
}

function pickRowFields(rec) {
    if (!rec || typeof rec !== 'object') return [];
    const entries = Object.entries(sanitizeRecordForDisplay(normalizeListRow(rec))).filter(([k, v]) => shouldExposeField(k, v));
    const scored = entries.map(([k, v]) => {
        if (v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
            return { k, v, score: -1 };
        }
        const lk = k.toLowerCase();
        let score = 0;
        if (/name|title|label|code|sku|product|customer|supplier|description|order|invoice/i.test(lk)) score += 5;
        if (/qty|quantity|amount|total|price|balance|stock|count|sum|paid|due/i.test(lk)) score += 4;
        if (/date|at|status|state|type|phone|email|id$/i.test(lk)) score += 3;
        if (v != null && String(v).length > 0) score += 1;
        return { k, v, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const out = [];
    for (const { k, v } of scored) {
        if (v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) continue;
        out.push([k, v]);
        if (out.length >= MAX_KEYS_PER_RECORD) break;
    }
    return out;
}

function formatRecordAsListLine(recordIndex, rec) {
    const n = recordIndex + 1;
    if (rec == null) return `${n}. —`;
    if (typeof rec !== 'object') return `${n}. ${stringifyScalar(rec)}`;

    const fields = pickRowFields(normalizeListRow(rec));
    if (!fields.length) return `${n}. _No details_`;

    const [[k0, v0], ...rest] = fields;
    const mainVal = stringifyScalar(v0);
    const isNameLike = /name|title|label|product|customer|description|code|sku/i.test(k0);

    const head = isNameLike ? waBold(mainVal) : `${waBold(humanizeKey(k0))} ${waItalic(`(${mainVal})`)}`;

    if (rest.length === 0) {
        return `${n}. ${head}`;
    }

    const bits = rest.map(([k, v]) => `${humanizeKey(k)} ${stringifyScalar(v)}`).join(' · ');
    return `${n}. ${head} ${waItalic(`(${bits})`)}`;
}

function formatObjectAsPlainWhatsApp(obj, maxChars, depth = 0) {
    if (obj == null) return '';
    if (typeof obj !== 'object') return sanitizeForWhatsAppValue(String(obj));
    if (Array.isArray(obj)) {
        if (obj.length === 0) return waItalic('(empty list)');
        const lines = [];
        for (let i = 0; i < Math.min(obj.length, 25); i++) {
            const item = obj[i];
            if (item != null && typeof item === 'object' && !Array.isArray(item)) {
                lines.push(formatRecordAsListLine(i, item));
            } else {
                lines.push(`${i + 1}. ${stringifyScalar(item)}`);
            }
            if (lines.join('\n\n').length > maxChars - 40) break;
        }
        return lines.join('\n\n').slice(0, maxChars);
    }

    const lines = [];
    for (const [k, v] of Object.entries(obj)) {
        if (!shouldExposeField(k, v)) continue;
        const label = humanizeKey(k);

        if (v != null && typeof v === 'object' && !Array.isArray(v) && depth < 2) {
            lines.push(waBold(label));
            lines.push(formatObjectAsPlainWhatsApp(v, Math.floor(maxChars / 2), depth + 1));
        } else if (Array.isArray(v)) {
            if (v.length === 0) lines.push(`• ${waBold(label)} ${waItalic('(empty)')}`);
            else if (v.every((x) => x == null || ['string', 'number', 'boolean'].includes(typeof x))) {
                lines.push(`• ${waBold(label)} ${waItalic(`(${v.map(stringifyScalar).join(' · ')})`)}`);
            } else {
                lines.push(`• ${waBold(label)} ${waItalic(`(${v.length} items — see app)`)}`);
            }
        } else {
            const val = stringifyScalar(v);
            if (/id|code|ref|sku|number/i.test(k) && val.length <= 40) {
                lines.push(`• ${waBold(label)}`);
                lines.push(waMonospaceBlock(val));
            } else {
                lines.push(`• ${waBold(label)} ${waItalic(`(${val || '—'})`)}`);
            }
        }
        if (lines.join('\n').length > maxChars - 20) break;
    }
    return lines.filter(Boolean).join('\n').slice(0, maxChars);
}

function humanizeActionTitle(actionId) {
    if (!actionId) return 'Summary';
    return String(actionId)
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function transformStructuredDataToWhatsApp(data, opts = {}) {
    const maxChars = Math.min(opts.maxChars || DEFAULT_MAX_CHARS, DEFAULT_MAX_CHARS);
    const title = opts.title || 'Details';

    if (data == null || data === '') {
        return waItalic('No data.');
    }

    const cleaned = typeof data === 'object' ? deepStripIds(data) : data;

    const topMessage = typeof cleaned === 'object' && !Array.isArray(cleaned) && typeof cleaned.message === 'string' && cleaned.message.trim() ? cleaned.message.trim() : '';

    const tableText = formatApiBodyAsWhatsAppTables(cleaned, maxChars - 120);
    if (tableText) {
        const parts = [waBold(sanitizeForWhatsAppValue(title))];
        if (topMessage) parts.push(topMessage);
        parts.push(tableText);
        return parts.join('\n\n').trim().slice(0, maxChars);
    }

    const collected = collectArrayFromApiBody(cleaned);
    const arr = collected ? collected.rows : null;

    if (arr && arr.length > 0) {
        const shown = Math.min(arr.length, MAX_LIST_ITEMS);
        const parts = [];
        parts.push(waBold(sanitizeForWhatsAppValue(title)));
        if (topMessage) parts.push(topMessage);
        parts.push(waItalic(`${arr.length} item(s) · showing ${shown}`));
        parts.push('');

        let body = '';
        for (let i = 0; i < shown; i++) {
            const line = formatRecordAsListLine(i, arr[i]);
            const next = body ? `${body}\n\n${line}` : line;
            if (next.length > maxChars - 100) {
                const more = arr.length - i;
                body = `${next.slice(0, maxChars - 140)}…\n\n${waItalic(`${more} more · open the app for the full list`)}`;
                return `${parts.join('\n')}\n${body}`.trim().slice(0, maxChars);
            }
            body = next;
        }
        if (arr.length > shown) {
            body += `\n\n${waItalic(`${arr.length - shown} more not shown`)}`;
        }
        return `${parts.join('\n')}\n${body}`.trim().slice(0, maxChars);
    }

    if (typeof cleaned === 'object' && !Array.isArray(cleaned)) {
        const inner = cleaned.data;
        if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
            const text = formatObjectAsPlainWhatsApp(inner, maxChars - 80);
            if (text && text.length > 5) {
                let out = `${waBold(sanitizeForWhatsAppValue(title))}`;
                if (topMessage) out += `\n${topMessage}`;
                out += `\n\n${text}`;
                return out.slice(0, maxChars);
            }
        }
        const flat = formatObjectAsPlainWhatsApp(cleaned, maxChars - 60);
        if (flat && flat.length > 5) {
            let out = `${waBold(sanitizeForWhatsAppValue(title))}`;
            if (topMessage) out += `\n${topMessage}`;
            out += `\n\n${flat}`;
            return out.slice(0, maxChars);
        }
    }

    return formatObjectAsPlainWhatsApp(typeof cleaned === 'object' ? cleaned : { value: cleaned }, maxChars, 0).slice(0, maxChars);
}

/** Split long replies so each chunk can be retried/decrypted reliably on the recipient device. */
function splitWhatsAppOutboundText(text, maxLen = WA_CHUNK_CHARS) {
    const t = String(text || '').trim();
    if (!t || t.length <= maxLen) return t ? [t] : [];

    const parts = [];
    let rest = t;
    while (rest.length > maxLen) {
        let cut = rest.lastIndexOf('\n\n', maxLen);
        if (cut < maxLen * 0.35) cut = rest.lastIndexOf('\n', maxLen);
        if (cut < maxLen * 0.25) cut = maxLen;
        parts.push(rest.slice(0, cut).trimEnd());
        rest = rest.slice(cut).trimStart();
    }
    if (rest) parts.push(rest);
    return parts;
}

const PDF_EXPORT_MAX_ROWS = 80;

function sectionFromRawRows(title, rawRows, maxRows = PDF_EXPORT_MAX_ROWS) {
    const normalized = rawRows.map(normalizeListRow).filter(isPlainObject);
    if (!normalized.length) return null;
    const slimmed = normalized.map(slimRowForTable);
    const columns = pickTableColumns(slimmed);
    if (!columns.length) return null;
    const headers = columns.map(humanizeKey);
    const shown = slimmed.slice(0, maxRows);
    const rows = shown.map((row) => columns.map((col) => cellValue(row, col) || '—'));
    return {
        title,
        headers,
        rows,
        totalCount: normalized.length,
        truncated: normalized.length > maxRows
    };
}

/**
 * Structured tables for PDF export (no char limits).
 * @returns {{ sections: Array<{ title: string, headers: string[], rows: string[][], totalCount?: number, truncated?: boolean }> }}
 */
function buildExportSectionsFromPayload(body, opts = {}) {
    const maxRows = opts.maxRows ?? PDF_EXPORT_MAX_ROWS;
    const cleaned = typeof body === 'object' && body ? deepStripIds(body) : body;
    const sections = [];

    const collected = collectArrayFromApiBody(cleaned);
    if (collected && collected.rows.length) {
        const main = sectionFromRawRows(humanizeKey(collected.key || 'Records'), collected.rows, maxRows);
        if (main) sections.push(main);

        for (const childKey of CHILD_ARRAY_KEYS) {
            const labelKey =
                childKey === 'purchases' || childKey === 'appliedCredits' ? 'supplierName' : 'customerName';
            const flat = flattenChildRows(collected.rows, childKey, labelKey);
            if (!flat.length) continue;
            const sec = sectionFromRawRows(CHILD_SECTION_TITLES[childKey] || humanizeKey(childKey), flat, maxRows);
            if (sec) sections.push(sec);
        }
    } else if (isPlainObject(cleaned) && (isPlainObject(cleaned.supplier) || isPlainObject(cleaned.customer))) {
        const single = normalizeListRow(cleaned);
        const main = sectionFromRawRows('Summary', [single], maxRows);
        if (main) sections.push(main);
        for (const childKey of CHILD_ARRAY_KEYS) {
            const arr = single[childKey];
            if (!Array.isArray(arr) || !arr.length) continue;
            const labelKey =
                childKey === 'purchases' || childKey === 'appliedCredits' ? 'supplierName' : 'customerName';
            const parentLabel = stringifyScalar(single[labelKey] || single.name || single.companyName);
            const flat = arr.filter(isPlainObject).map((c) => ({ ...c, [labelKey]: parentLabel }));
            const sec = sectionFromRawRows(CHILD_SECTION_TITLES[childKey] || humanizeKey(childKey), flat, maxRows);
            if (sec) sections.push(sec);
        }
    }

    return { sections };
}

function formatAgentApiResultForWhatsApp(agentApiResult, opts = {}) {
    const maxChars = Math.min(opts.maxChars || DEFAULT_MAX_CHARS, DEFAULT_MAX_CHARS);

    if (agentApiResult == null) {
        return 'No data was returned.';
    }

    if (!agentApiResult.ok) {
        const p = unwrapPayload(agentApiResult);
        const msg = (p && typeof p === 'object' && p.message && String(p.message)) || (typeof p === 'string' ? p : null) || `Request failed (HTTP ${agentApiResult.status || 0}).`;
        const extra = p && typeof p === 'object' && p.error ? ` ${waItalic(sanitizeForWhatsAppValue(String(p.error)))}` : '';
        return `${sanitizeForWhatsAppValue(String(msg))}${extra}`.slice(0, maxChars);
    }

    const body = unwrapPayload(agentApiResult);
    if (body == null || body === '') {
        return 'Success, but the response body was empty.';
    }

    const title = humanizeActionTitle(agentApiResult.actionId);
    return transformStructuredDataToWhatsApp(body, { title, maxChars }).slice(0, maxChars);
}

module.exports = {
    formatAgentApiResultForWhatsApp,
    transformStructuredDataToWhatsApp,
    splitWhatsAppOutboundText,
    unwrapPayload,
    collectArrayFromApiBody,
    humanizeKey,
    sanitizeForWhatsAppValue,
    waBold,
    waItalic,
    waMonospaceBlock,
    waTableBlock,
    buildAlignedTable,
    formatObjectsAsTable,
    normalizeListRow,
    buildExportSectionsFromPayload,
    humanizeActionTitle
};
