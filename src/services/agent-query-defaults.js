/**
 * Default query params merged before agent HTTP GETs when the model omits them.
 */
const BY_ACTION_ID = {
    'sale.list_all': { page: 1, limit: 50, paymentStatus: 'all' },
    'customer.list_all': { page: 1, limit: 50 },
    'customer.list_paginated': { page: 1, limit: 50 },
    'supplier.list_all': { page: 1, limit: 50 },
    'expense.list_all': { page: 1, limit: 50 },
    'product.list_all': { page: 1, limit: 50 },
    'branch.list_all': { page: 1, limit: 50 },
    'warehouse.list_all': { page: 1, limit: 50 },
    'salesman.list_all': { page: 1, limit: 50 },
    'organization.list_all': { page: 1, limit: 50 },
    'user.list': { page: 1, limit: 50 },
    'user.list_non_customers': { page: 1, limit: 50 },
    'sale_update_log.list_all': { page: 1, limit: 50 },
    'variant.list_all': { page: 1, limit: 50 },
    'category.list_all': { page: 1, limit: 50 },
    'subcategory.list_all': { page: 1, limit: 50 },
    'transfer_inventory.list_all': { page: 1, limit: 50 },
    'branch_inventory.list_all': { page: 1, limit: 50 },
    'warehouse_inventory.list_all': { page: 1, limit: 50 },
    'supplier_accounting.purchases_data': { page: 1, limit: 50, paymentStatus: 'all' },
    'customer_accounting.sales_data': { page: 1, limit: 50, paymentStatus: 'all' },
    'domain.sales': { page: 1, limit: 50, paymentStatus: 'all' },
    'domain.customers': { page: 1, limit: 50 },
    'domain.suppliers': { page: 1, limit: 50 },
    'domain.inventory': { page: 1, limit: 50 },
    'domain.transfers': { page: 1, limit: 50 },
    'domain.expenses': { page: 1, limit: 50 },
    'domain.products': { page: 1, limit: 50 },
    'domain.locations': { page: 1, limit: 50 },
    'domain.users': { page: 1, limit: 50 },
    'domain.customer_payments': { page: 1, limit: 50 },
    'domain.supplier_payments': { page: 1, limit: 50 },
    'domain.credit_debt': { page: 1, limit: 50 },
    'domain.customer_accounting': { page: 1, limit: 50, paymentStatus: 'all' },
    'domain.supplier_accounting': { page: 1, limit: 50, paymentStatus: 'all' },
    'domain.organization': { page: 1, limit: 50 },
    'domain.audit': { page: 1, limit: 50 },
    'domain.backup': { page: 1, limit: 50 },
    'domain.salesman': { page: 1, limit: 50 }
};

const toNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

const mergeAgentQueryDefaults = (actionId, query = {}) => {
    const defaults = BY_ACTION_ID[actionId];
    if (!defaults) return { ...query };

    const merged = { ...defaults, ...query };
    if (merged.page !== undefined) merged.page = toNum(merged.page, defaults.page);
    if (merged.limit !== undefined) merged.limit = toNum(merged.limit, defaults.limit);
    return merged;
};

module.exports = {
    mergeAgentQueryDefaults,
    BY_ACTION_ID
};
