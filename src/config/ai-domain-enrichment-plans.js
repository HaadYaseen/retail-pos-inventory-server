/**
 * Optional follow-up GETs after a primary /api/ai/:domain/query succeeds.
 * Each plan returns requests to run in parallel via agentInternalGet.
 */

const ENRICHMENT_LIMIT = 10;

const planCustomers = (ctx) => {
    if (!ctx.customerId) return [];
    const id = ctx.customerId;
    return [
        { key: 'paymentSummary', path: `/api/customer-payment/payment-summary/${id}`, params: {} },
        { key: 'recentSales', path: `/api/customer-payment/customer-sales/${id}`, params: { page: 1, limit: ENRICHMENT_LIMIT } },
        { key: 'credits', path: `/api/customer-credit-debt/credits/${id}`, params: {} },
        { key: 'debts', path: `/api/customer-credit-debt/debts/${id}`, params: {} },
        { key: 'pendingPayments', path: `/api/customer-payment/pending-payments/${id}`, params: {} }
    ];
};

const planSuppliers = (ctx) => {
    if (!ctx.supplierId) return [];
    const id = ctx.supplierId;
    return [
        { key: 'paymentSummary', path: `/api/supplier-payment/payment-summary/${id}`, params: {} },
        { key: 'paymentHistory', path: `/api/supplier-payment/payment-history/${id}`, params: { page: 1, limit: ENRICHMENT_LIMIT } },
        { key: 'purchaseItems', path: `/api/supplier-payment/purchase-items/${id}`, params: {} },
        { key: 'pendingPayments', path: `/api/supplier-payment/pending-payments/${id}`, params: {} }
    ];
};

const planSales = (ctx) => {
    if (!ctx.saleId) return [];
    const id = ctx.saleId;
    return [
        { key: 'paymentsBySale', path: `/api/customer-payment/by-sale/${id}`, params: {} },
        { key: 'saleItems', path: `/api/customer-payment/sale-items/${id}`, params: {} },
        { key: 'auditLogs', path: `/api/sale-update-log/sale/${id}`, params: { page: 1, limit: ENRICHMENT_LIMIT } },
        { key: 'journalEntries', path: `/api/customer-accounting/sale/${id}/journal-entries`, params: {} }
    ];
};

const planProducts = (ctx) => {
    const requests = [];
    if (ctx.productId) {
        requests.push({
            key: 'variants',
            path: `/api/product-variant/get-by-product-id/${ctx.productId}`,
            params: {}
        });
    }
    if (ctx.barcode) {
        requests.push({
            key: 'variantByBarcode',
            path: `/api/product-variant/get/${encodeURIComponent(ctx.barcode)}`,
            params: {}
        });
        requests.push({
            key: 'branchStockByBarcode',
            path: `/api/branch-inventory/barcode/${encodeURIComponent(ctx.barcode)}`,
            params: {}
        });
    }
    return requests;
};

const planCustomerPayments = (ctx) => {
    if (!ctx.customerId) return [];
    const id = ctx.customerId;
    return [
        { key: 'purchaseHistory', path: '/api/customer/purchase-history', params: { search: ctx.customerName || '', page: 1, limit: 5 } },
        { key: 'credits', path: `/api/customer-credit-debt/credits/${id}`, params: {} },
        { key: 'debts', path: `/api/customer-credit-debt/debts/${id}`, params: {} }
    ];
};

const planSupplierPayments = (ctx) => {
    if (!ctx.supplierId) return [];
    const id = ctx.supplierId;
    return [
        { key: 'supplierDetail', path: `/api/supplier/get/${id}`, params: {} },
        { key: 'purchaseItems', path: `/api/supplier-payment/purchase-items/${id}`, params: {} }
    ];
};

const planInventory = (ctx) => {
    if (!ctx.barcode) return [];
    const b = encodeURIComponent(ctx.barcode);
    return [
        { key: 'warehouseStock', path: `/api/warehouse-inventory/barcode/${b}`, params: {} },
        { key: 'variant', path: `/api/product-variant/get/${b}`, params: {} }
    ];
};

const planTransfers = (ctx) => {
    if (!ctx.transferId) return [];
    return [{ key: 'transferDetail', path: `/api/transfer-inventory/get/${ctx.transferId}`, params: {} }];
};

const planExpenses = (ctx) => {
    if (!ctx.expenseId) return [];
    return [{ key: 'expenseDetail', path: `/api/expense/get/${ctx.expenseId}`, params: {} }];
};

const AI_DOMAIN_ENRICHMENT_PLANS = {
    customers: planCustomers,
    suppliers: planSuppliers,
    sales: planSales,
    products: planProducts,
    customer_payments: planCustomerPayments,
    supplier_payments: planSupplierPayments,
    inventory: planInventory,
    transfers: planTransfers,
    expenses: planExpenses
};

module.exports = {
    AI_DOMAIN_ENRICHMENT_PLANS,
    ENRICHMENT_LIMIT
};
