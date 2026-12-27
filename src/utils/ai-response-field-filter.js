/**
 * Strip Mongo / internal IDs from AI-facing text and tables (web + WhatsApp).
 */

/** Standard 24-char ObjectId; also tolerate truncated hex ids in legacy rows. */
const MONGO_ID_RE = /^[a-f0-9]{12,24}$/i;

const HIDDEN_KEYS = new Set([
    '_id',
    '__v',
    'password',
    'plainPassword',
    'token',
    'refreshToken',
    'authorization',
    'organization',
    'addedBy',
    'updatedBy',
    'deletedBy',
    'deletedAt',
    'isDeleted',
    'parentSale',
    'childSale',
    'customerPayment',
    'inventoryPayment'
]);

/** Populated ref keys — use *Name fields instead of raw id columns. */
const REF_OBJECT_KEYS = new Set([
    'customer',
    'supplier',
    'salesman',
    'branch',
    'warehouse',
    'location',
    'variant',
    'product',
    'purchase',
    'sale',
    'parentSale',
    'appliedToPurchase',
    'sourceSale',
    'sourcePayment',
    'stock',
    'user',
    'role',
    'connection',
    'conversation'
]);

const ALLOWED_ID_LIKE_KEYS = new Set([
    'customsaleid',
    'saleid',
    'referencenumber',
    'paymentnumber',
    'barcode',
    'sku',
    'invoicenumber',
    'ordernumber'
]);

function isMongoObjectId(value) {
    if (value == null) return false;
    if (typeof value === 'object' && value._id != null) {
        return isMongoObjectId(value._id);
    }
    const s = String(value).trim();
    return MONGO_ID_RE.test(s);
}

function isInternalIdKey(key) {
    const lk = String(key || '').toLowerCase();
    if (HIDDEN_KEYS.has(key) || lk.endsWith('_id') || lk === 'id') return true;
    if (lk.endsWith('id') && !ALLOWED_ID_LIKE_KEYS.has(lk)) {
        return true;
    }
    return false;
}

function shouldExposeField(key, value) {
    if (!key || HIDDEN_KEYS.has(key) || String(key).startsWith('_')) return false;
    if (isInternalIdKey(key)) return false;
    if (isMongoObjectId(value)) return false;

    const lk = String(key).toLowerCase();
    if (REF_OBJECT_KEYS.has(lk)) {
        if (value != null && typeof value === 'object') return false;
        if (isMongoObjectId(value)) return false;
        if (typeof value === 'string' && MONGO_ID_RE.test(value.trim())) return false;
    }

    return true;
}

function nameFromRef(value) {
    if (value == null) return null;
    if (typeof value === 'string') {
        return isMongoObjectId(value) ? null : value.trim() || null;
    }
    if (typeof value === 'object' && value.name != null) return String(value.name);
    if (typeof value === 'object' && value.companyName != null) return String(value.companyName);
    if (typeof value === 'object' && value.customSaleId != null) return String(value.customSaleId);
    if (typeof value === 'object' && value.referenceNumber != null) return String(value.referenceNumber);
    return null;
}

/**
 * Flatten one API record for display (no _id / ref object ids).
 */
function sanitizeRecordForDisplay(row) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
    const out = {};

    for (const [k, v] of Object.entries(row)) {
        if (!shouldExposeField(k, v)) continue;
        if (v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) continue;
        if (Array.isArray(v)) continue;
        out[k] = v;
    }

    for (const refKey of REF_OBJECT_KEYS) {
        if (!(refKey in row)) continue;
        const label = nameFromRef(row[refKey]);
        if (!label) continue;
        if (refKey === 'customer' && !out.customerName) out.customerName = label;
        else if (refKey === 'supplier' && !out.supplierName) out.supplierName = label;
        else if (refKey === 'salesman' && !out.salesmanName) out.salesmanName = label;
        else if ((refKey === 'branch' || refKey === 'warehouse' || refKey === 'location') && !out.locationName) {
            out.locationName = label;
        } else if (refKey === 'sale' && !out.saleId && !out.customSaleId) {
            out.saleId = label;
        }
    }

    if (row.customSaleId != null && out.customSaleId == null) out.customSaleId = row.customSaleId;
    if (row.referenceNumber != null && out.referenceNumber == null) out.referenceNumber = row.referenceNumber;
    if (row.name != null && (!out.customerName || isMongoObjectId(out.customerName))) {
        out.customerName = String(row.name);
    }
    if (row.companyName != null && (!out.supplierName || isMongoObjectId(out.supplierName))) {
        out.supplierName = String(row.companyName);
    }
    delete out.customer;
    delete out.supplier;
    delete out.salesman;

    return out;
}

function deepStripIds(value, depth = 0) {
    if (value == null || depth > 12) return value;
    if (Array.isArray(value)) {
        return value.map((item) => deepStripIds(item, depth + 1));
    }
    if (typeof value !== 'object' || value instanceof Date) {
        return isMongoObjectId(value) ? undefined : value;
    }

    const out = {};
    for (const [k, v] of Object.entries(value)) {
        if (!shouldExposeField(k, v)) continue;
        if (v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
            const nested = deepStripIds(v, depth + 1);
            if (nested != null && (typeof nested !== 'object' || Object.keys(nested).length > 0)) {
                out[k] = nested;
            }
            continue;
        }
        if (Array.isArray(v)) {
            const arr = deepStripIds(v, depth + 1);
            if (Array.isArray(arr) && arr.length) out[k] = arr;
            continue;
        }
        out[k] = v;
    }
    return out;
}

module.exports = {
    MONGO_ID_RE,
    HIDDEN_KEYS,
    isMongoObjectId,
    isInternalIdKey,
    shouldExposeField,
    sanitizeRecordForDisplay,
    deepStripIds,
    nameFromRef
};
