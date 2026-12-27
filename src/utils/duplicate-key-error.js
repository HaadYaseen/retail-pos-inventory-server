const COLLECTION_ENTITY = {
    suppliers: 'supplier',
    users: 'user',
    customers: 'customer',
    products: 'product',
    organizations: 'organization',
    salesmen: 'salesman',
    warehouses: 'warehouse',
    branches: 'branch',
    categories: 'category',
    subcategories: 'subcategory',
    productvariants: 'product variant',
    barcodes: 'barcode',
    roles: 'role'
};

const FIELD_LABELS = {
    phone: 'phone number',
    phoneNumber: 'phone number',
    email: 'email address',
    name: 'name',
    username: 'username',
    companyName: 'company name',
    taxNumber: 'tax number',
    ntnNumber: 'NTN number',
    strnNumber: 'STRN number',
    organizationPhoneNumber: 'organization phone number',
    organizationEmail: 'organization email',
    organizationName: 'organization name'
};

const IGNORED_INDEX_FIELDS = new Set(['organization', '_id', '__v']);

function inferEntityFromError(error) {
    const message = error?.message || '';
    const match = message.match(/collection:\s*\w+\.(\w+)/i);
    if (match && COLLECTION_ENTITY[match[1]]) {
        return COLLECTION_ENTITY[match[1]];
    }
    return 'record';
}

function getDuplicateField(error) {
    const keyPattern = error?.keyPattern || {};
    const keyValue = error?.keyValue || {};
    const patternFields = Object.keys(keyPattern).filter((key) => !IGNORED_INDEX_FIELDS.has(key));
    if (patternFields.length > 0) {
        return patternFields[0];
    }
    return Object.keys(keyValue).find((key) => !IGNORED_INDEX_FIELDS.has(key)) || null;
}

function formatFieldLabel(field) {
    if (!field) return 'value';
    return (
        FIELD_LABELS[field] ||
        field
            .replace(/([A-Z])/g, ' $1')
            .replace(/_/g, ' ')
            .trim()
            .toLowerCase()
    );
}

function formatDuplicateValue(value) {
    if (value === null || value === undefined || value === '') {
        return null;
    }
    if (typeof value === 'object' && value.toString) {
        const asString = value.toString();
        if (asString !== '[object Object]') {
            return asString;
        }
    }
    return String(value);
}

/**
 * Build a user-facing duplicate-key message and optional field metadata.
 * @param {import('mongodb').MongoError | import('mongodb').MongoServerError} error
 * @returns {{ message: string, field: string|null, fieldErrors: Record<string, string> }}
 */
function formatDuplicateKeyError(error) {
    const entity = inferEntityFromError(error);
    const keyPattern = error?.keyPattern || {};
    const hasOrganizationScope = Object.keys(keyPattern).includes('organization');
    const field = getDuplicateField(error);
    const fieldLabel = formatFieldLabel(field);
    const duplicateValue = field ? formatDuplicateValue(error?.keyValue?.[field]) : null;

    let message;
    const scopeSuffix = hasOrganizationScope ? ' in your organization' : '';
    if (field && duplicateValue) {
        message = `A ${entity} with this ${fieldLabel} (${duplicateValue}) already exists${scopeSuffix}.`;
    } else if (field) {
        message = `A ${entity} with this ${fieldLabel} already exists${scopeSuffix}.`;
    } else {
        message = `A ${entity} with the same unique value already exists${scopeSuffix}.`;
    }

    const fieldErrors = field ? { [field]: message } : {};

    return {
        message,
        field,
        fieldErrors
    };
}

function isDuplicateKeyError(error) {
    return Boolean(error && (error.code === 11000 || error.code === '11000'));
}

module.exports = {
    formatDuplicateKeyError,
    isDuplicateKeyError
};
