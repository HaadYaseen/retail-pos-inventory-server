/**
 * One AI-facing GET per domain: /api/ai/:domain/query
 * Underlying REST routes are unchanged; this layer maps canonical query params to them.
 */

const AI_DOMAIN_REGISTRY = [
    {
        id: 'sales',
        description: 'Sales invoices: list, filters by date, payment status, customer/salesman search.',
        keywords: ['sale', 'sales', 'invoice', 'invoices', 'billing', 'sold'],
        listPath: '/api/sale/all',
        detailPath: '/api/sale/get/:id',
        detailIdParam: 'id',
        listQueryMap: (q) => ({
            page: q.page,
            limit: q.limit,
            paymentStatus: q.paymentStatus,
            timeFrame: q.timeFrame,
            startDate: q.startDate || q.dateFrom,
            endDate: q.endDate || q.dateTo,
            search: q.search,
            searchBy: q.searchBy,
            customSaleId: q.customSaleId,
            customerName: q.customerName || q.entityName,
            customerPhone: q.customerPhone,
            salesmanName: q.salesmanName,
            salesmanPhone: q.salesmanPhone,
            branch: q.branch,
            warehouse: q.warehouse,
            sortBy: q.sortBy,
            sortOrder: q.sortOrder
        })
    },
    {
        id: 'customers',
        description: 'Customers: list, balances; detail (entityName) returns purchases with products/prices/totals plus related payments and credits.',
        keywords: ['customer', 'customers', 'client', 'buyer'],
        listPath: '/api/customer/get-paginated-customers',
        alternatePaths: {
            purchase_history: '/api/customer/purchase-history',
            all_balances: '/api/customer/all'
        },
        detailPath: null,
        listQueryMap: (q, sub) => {
            if (sub === 'purchase_history') {
                return { pathKey: 'purchase_history', page: q.page, limit: q.limit, search: q.search || q.entityName, sortBy: q.sortBy, sortOrder: q.sortOrder };
            }
            if (sub === 'all_balances') {
                return { pathKey: 'all_balances', search: q.search || q.entityName };
            }
            return { page: q.page, limit: q.limit, search: q.search || q.entityName };
        }
    },
    {
        id: 'suppliers',
        description: 'Suppliers: list, search; list/detail use payment summary (purchases, payments, balances).',
        keywords: ['supplier', 'suppliers', 'vendor', 'vendors'],
        listPath: '/api/supplier/all',
        alternatePaths: {
            payment_summary: '/api/supplier-payment/payment-summary',
            paginated: '/api/supplier/all'
        },
        detailPath: '/api/supplier-payment/payment-summary/:id',
        detailIdParam: 'id',
        listQueryMap: (q, sub) => {
            if (sub === 'paginated') {
                return { pathKey: 'paginated', page: q.page, limit: q.limit, search: q.search || q.entityName };
            }
            return {
                pathKey: 'payment_summary',
                page: q.page,
                limit: q.limit,
                search: q.search || q.entityName,
                status: q.status,
                balanceType: q.balanceType,
                sortBy: q.sortBy,
                sortOrder: q.sortOrder
            };
        }
    },
    {
        id: 'inventory',
        description: 'Stock: branch or warehouse inventory, barcode lookup, all-stock views.',
        keywords: ['stock', 'stocks', 'inventory', 'barcode'],
        listPath: '/api/branch-inventory/all',
        alternatePaths: {
            warehouse_all: '/api/warehouse-inventory/all',
            branch_barcode: '/api/branch-inventory/barcode/:barcode',
            warehouse_barcode: '/api/warehouse-inventory/barcode/:barcode',
            branch_by_location: '/api/branch-inventory/branch/:id',
            branch_paginated: '/api/branch-inventory/paginated/:id',
            warehouse_by_location: '/api/warehouse-inventory/warehouse/:id',
            warehouse_paginated: '/api/warehouse-inventory/paginated/:id'
        },
        detailPath: '/api/branch-inventory/get/:id',
        detailIdParam: 'id',
        listQueryMap: (q, sub) => {
            const scope = String(q.scope || q.locationType || 'branch').toLowerCase();
            const locId = q.locationId || q.branchId || q.warehouseId;
            if (sub === 'branch_by_location' || (sub === 'by_location' && scope === 'branch' && locId)) {
                return { pathKey: 'branch_by_location', pathParams: { id: locId }, page: q.page, limit: q.limit, search: q.search };
            }
            if (sub === 'branch_paginated' && locId) {
                return { pathKey: 'branch_paginated', pathParams: { id: locId }, page: q.page, limit: q.limit, search: q.search };
            }
            if (sub === 'warehouse_by_location' || (sub === 'by_location' && scope === 'warehouse' && locId)) {
                return { pathKey: 'warehouse_by_location', pathParams: { id: locId }, page: q.page, limit: q.limit, search: q.search };
            }
            if (sub === 'warehouse_paginated' && locId) {
                return { pathKey: 'warehouse_paginated', pathParams: { id: locId }, page: q.page, limit: q.limit, search: q.search };
            }
            if (sub === 'barcode' || q.barcode) {
                const barcode = q.barcode;
                return {
                    pathKey: scope === 'warehouse' ? 'warehouse_barcode' : 'branch_barcode',
                    barcode,
                    pathParams: { barcode }
                };
            }
            if (scope === 'warehouse' || sub === 'warehouse_all') {
                return { pathKey: 'warehouse_all', page: q.page, limit: q.limit, search: q.search, warehouseIds: q.warehouseIds, supplierIds: q.supplierIds };
            }
            return {
                page: q.page,
                limit: q.limit,
                search: q.search,
                branchIds: q.branchIds,
                warehouseIds: q.warehouseIds,
                supplierIds: q.supplierIds
            };
        }
    },
    {
        id: 'transfers',
        description: 'Inventory transfers.',
        keywords: ['transfer', 'transfers', 'movement'],
        listPath: '/api/transfer-inventory/all',
        detailPath: '/api/transfer-inventory/get/:id',
        detailIdParam: 'id',
        alternatePaths: {
            by_branch: '/api/transfer-inventory/branch/:id',
            by_warehouse: '/api/transfer-inventory/warehouse/:id'
        },
        listQueryMap: (q, sub) => {
            if (sub === 'by_branch' && (q.branchId || q.branch)) {
                return { pathKey: 'by_branch', pathParams: { id: q.branchId || q.branch }, page: q.page, limit: q.limit, search: q.search };
            }
            if (sub === 'by_warehouse' && (q.warehouseId || q.warehouse)) {
                return { pathKey: 'by_warehouse', pathParams: { id: q.warehouseId || q.warehouse }, page: q.page, limit: q.limit, search: q.search };
            }
            return {
                page: q.page,
                limit: q.limit,
                status: q.status,
                branch: q.branch,
                warehouse: q.warehouse,
                timeFrame: q.timeFrame,
                direction: q.direction,
                search: q.search
            };
        }
    },
    {
        id: 'expenses',
        description: 'Expenses list and detail.',
        keywords: ['expense', 'expenses', 'cost'],
        listPath: '/api/expense/all',
        detailPath: '/api/expense/get/:id',
        detailIdParam: 'id',
        listQueryMap: (q) => ({
            page: q.page,
            limit: q.limit,
            category: q.category || q.type,
            branch: q.branch,
            warehouse: q.warehouse,
            timeFrame: q.timeFrame,
            search: q.search
        })
    },
    {
        id: 'products',
        description: 'Products, variants, barcodes, paginated barcodes.',
        keywords: ['product', 'products', 'item', 'sku', 'variant'],
        listPath: '/api/product-variant/get-paginated-barcodes',
        detailPath: '/api/product/get/:id',
        detailIdParam: 'id',
        alternatePaths: {
            variant_barcode: '/api/product-variant/get/:barcode',
            variants_by_product: '/api/product-variant/get-by-product-id/:id',
            product_barcode: '/api/product/getByBarcode/:barcode'
        },
        listQueryMap: (q, sub) => {
            if (sub === 'product_barcode' && q.barcode) {
                return { pathKey: 'product_barcode', pathParams: { barcode: q.barcode } };
            }
            if (q.barcode) {
                return { pathKey: 'variant_barcode', barcode: q.barcode, pathParams: { barcode: q.barcode } };
            }
            if (q.productId) {
                return { pathKey: 'variants_by_product', id: q.productId, pathParams: { id: q.productId } };
            }
            return { page: q.page, limit: q.limit, search: q.search };
        }
    },
    {
        id: 'locations',
        description: 'Branches and warehouses.',
        keywords: ['branch', 'branches', 'warehouse', 'warehouses', 'outlet'],
        listPath: '/api/warehouse/all',
        alternatePaths: {
            branch_list: '/api/branch/all',
            branch_detail: '/api/branch/get/:id',
            warehouse_detail: '/api/warehouse/get/:id'
        },
        detailPath: '/api/warehouse/get/:id',
        detailIdParam: 'id',
        listQueryMap: (q, sub) => {
            const scope = String(q.scope || '').toLowerCase();
            if (sub === 'branch_list' || (sub === 'list' && scope === 'branch')) {
                return { pathKey: 'branch_list', page: q.page, limit: q.limit };
            }
            if (sub === 'branch_detail' && q.entityId) {
                return { pathKey: 'branch_detail', id: q.entityId, pathParams: { id: q.entityId } };
            }
            if (sub === 'warehouse_detail' && q.entityId) {
                return { pathKey: 'warehouse_detail', id: q.entityId, pathParams: { id: q.entityId } };
            }
            if (scope === 'branch') {
                return { pathKey: 'branch_list', page: q.page, limit: q.limit };
            }
            return { page: q.page, limit: q.limit, search: q.search };
        }
    },
    {
        id: 'users',
        description: 'Users, profile, staff list.',
        keywords: ['user', 'users', 'staff', 'team', 'employee'],
        listPath: '/api/user/',
        detailPath: '/api/user/get/:id',
        detailIdParam: 'id',
        alternatePaths: {
            profile: '/api/user/profile',
            non_customers: '/api/user/non-customers',
            permissions: '/api/system-roles/permissions',
            roles: '/api/system-roles/',
            role_detail: '/api/system-roles/:id'
        },
        listQueryMap: (q, sub) => {
            if (sub === 'profile') return { pathKey: 'profile' };
            if (sub === 'non_customers') return { pathKey: 'non_customers', page: q.page, limit: q.limit, search: q.search };
            if (sub === 'permissions') return { pathKey: 'permissions' };
            if (sub === 'roles' || sub === 'roles_list') return { pathKey: 'roles', page: q.page, limit: q.limit, search: q.search };
            if (sub === 'role_detail' && q.entityId) return { pathKey: 'role_detail', pathParams: { id: q.entityId } };
            return { page: q.page, limit: q.limit, search: q.search, role: q.role, branch: q.branch, warehouse: q.warehouse };
        }
    },
    {
        id: 'customer_payments',
        description: 'Customer payment summaries, history, ledger, outstanding.',
        keywords: ['customer payment', 'receivable', 'collection'],
        listPath: '/api/customer-payment/payment-summary',
        detailPath: '/api/customer-payment/payment-summary/:id',
        detailIdParam: 'id',
        alternatePaths: {
            history: '/api/customer-payment/payment-history/:id',
            ledger: '/api/customer-payment/statement-ledger/:id',
            outstanding: '/api/customer-payment/outstanding-balances',
            credits: '/api/customer-payment/available-credits/:id',
            pending: '/api/customer-payment/pending-payments/:id',
            by_sale: '/api/customer-payment/by-sale/:id',
            customer_sales: '/api/customer-payment/customer-sales/:id',
            sale_items: '/api/customer-payment/sale-items/:id',
            payment_details: '/api/customer-payment/payment-details/:id'
        },
        listQueryMap: (q, sub) => {
            if (sub === 'outstanding') return { pathKey: 'outstanding', page: q.page, limit: q.limit };
            if (sub === 'history' && q.entityId) return { pathKey: 'history', pathParams: { id: q.entityId }, page: q.page, limit: q.limit };
            if (sub === 'ledger' && q.entityId)
                return {
                    pathKey: 'ledger',
                    pathParams: { id: q.entityId },
                    from: q.from,
                    to: q.to,
                    startDate: q.startDate,
                    endDate: q.endDate
                };
            if (sub === 'credits' && q.entityId) return { pathKey: 'credits', pathParams: { id: q.entityId } };
            if (sub === 'pending' && q.entityId) return { pathKey: 'pending', pathParams: { id: q.entityId } };
            if (sub === 'by_sale' && q.saleId) return { pathKey: 'by_sale', pathParams: { id: q.saleId } };
            if (sub === 'customer_sales' && q.entityId) return { pathKey: 'customer_sales', pathParams: { id: q.entityId }, page: q.page, limit: q.limit };
            if (sub === 'sale_items' && q.saleId) return { pathKey: 'sale_items', pathParams: { id: q.saleId } };
            if (sub === 'payment_details' && (q.paymentId || q.id)) {
                return { pathKey: 'payment_details', pathParams: { id: q.paymentId || q.id } };
            }
            return { page: q.page, limit: q.limit, search: q.search };
        }
    },
    {
        id: 'supplier_payments',
        description: 'Supplier payment summaries, history, ledger, outstanding.',
        keywords: ['supplier payment', 'vendor payment', 'payable'],
        listPath: '/api/supplier-payment/payment-summary',
        detailPath: '/api/supplier-payment/payment-summary/:id',
        detailIdParam: 'id',
        alternatePaths: {
            history: '/api/supplier-payment/payment-history/:id',
            ledger: '/api/supplier-payment/statement-ledger/:id',
            outstanding: '/api/supplier-payment/outstanding-balances',
            credits: '/api/supplier-payment/available-credits/:id',
            pending: '/api/supplier-payment/pending-payments/:id',
            purchase_items: '/api/supplier-payment/purchase-items/:id'
        },
        listQueryMap: (q, sub) => {
            if (sub === 'outstanding') return { pathKey: 'outstanding', page: q.page, limit: q.limit };
            if (sub === 'history' && q.entityId) return { pathKey: 'history', pathParams: { id: q.entityId }, page: q.page, limit: q.limit };
            if (sub === 'ledger' && q.entityId)
                return {
                    pathKey: 'ledger',
                    pathParams: { id: q.entityId },
                    from: q.from,
                    to: q.to,
                    startDate: q.startDate,
                    endDate: q.endDate
                };
            if (sub === 'credits' && q.entityId) return { pathKey: 'credits', pathParams: { id: q.entityId } };
            if (sub === 'pending' && q.entityId) return { pathKey: 'pending', pathParams: { id: q.entityId } };
            if (sub === 'purchase_items' && q.entityId) return { pathKey: 'purchase_items', pathParams: { id: q.entityId } };
            return { page: q.page, limit: q.limit, search: q.search };
        }
    },
    {
        id: 'credit_debt',
        description: 'Customer credits and debts.',
        keywords: ['credit', 'debt', 'outstanding balance'],
        listPath: '/api/customer-credit-debt/summary',
        alternatePaths: {
            credits_row: '/api/customer-credit-debt/credits/:id',
            debts_row: '/api/customer-credit-debt/debts/:id',
            customers_credits: '/api/customer-credit-debt/customers/credits',
            customers_debts: '/api/customer-credit-debt/customers/debts'
        },
        detailPath: null,
        listQueryMap: (q, sub) => {
            if (sub === 'customers_credits') return { pathKey: 'customers_credits', page: q.page, limit: q.limit, status: q.status };
            if (sub === 'customers_debts') return { pathKey: 'customers_debts', page: q.page, limit: q.limit, status: q.status };
            if (sub === 'credits_row' && q.entityId) return { pathKey: 'credits_row', pathParams: { id: q.entityId } };
            if (sub === 'debts_row' && q.entityId) return { pathKey: 'debts_row', pathParams: { id: q.entityId } };
            return {};
        }
    },
    {
        id: 'customer_accounting',
        description: 'Customer accounting: sales accounting, ledgers, aging.',
        keywords: ['customer accounting', 'receivables aging', 'sales accounting'],
        listPath: '/api/customer-accounting/sales-accounting',
        detailPath: '/api/customer-accounting/ledger/:id',
        detailIdParam: 'id',
        alternatePaths: {
            ledgers_all: '/api/customer-accounting/ledgers',
            inventory: '/api/customer-accounting/inventory-accounting',
            aging: '/api/customer-accounting/receivables-aging',
            journal: '/api/customer-accounting/sale/:id/journal-entries'
        },
        listQueryMap: (q, sub) => {
            if (sub === 'ledgers_all') return { pathKey: 'ledgers_all', page: q.page, limit: q.limit, search: q.search };
            if (sub === 'inventory') return { pathKey: 'inventory', dateFrom: q.dateFrom, dateTo: q.dateTo };
            if (sub === 'aging') return { pathKey: 'aging', asOfDate: q.asOfDate || q.dateTo };
            if (sub === 'journal' && q.saleId) return { pathKey: 'journal', pathParams: { id: q.saleId } };
            return {
                startDate: q.startDate || q.dateFrom,
                endDate: q.endDate || q.dateTo,
                customerId: q.customerId || q.entityId,
                page: q.page,
                limit: q.limit,
                paymentStatus: q.paymentStatus
            };
        }
    },
    {
        id: 'supplier_accounting',
        description: 'Supplier accounting: purchases, ledgers, payables aging.',
        keywords: ['supplier accounting', 'payables aging', 'purchase accounting'],
        listPath: '/api/supplier-accounting/purchases-accounting',
        detailPath: '/api/supplier-accounting/ledger/:id',
        detailIdParam: 'id',
        alternatePaths: {
            ledgers_all: '/api/supplier-accounting/ledgers',
            inventory: '/api/supplier-accounting/inventory-accounting',
            aging: '/api/supplier-accounting/payables-aging',
            journal: '/api/supplier-accounting/purchase/:id/journal-entries'
        },
        listQueryMap: (q, sub) => {
            if (sub === 'ledgers_all') return { pathKey: 'ledgers_all', page: q.page, limit: q.limit, search: q.search };
            if (sub === 'inventory') return { pathKey: 'inventory', dateFrom: q.dateFrom, dateTo: q.dateTo };
            if (sub === 'aging') return { pathKey: 'aging', asOfDate: q.asOfDate || q.dateTo };
            if (sub === 'journal' && q.purchaseId) return { pathKey: 'journal', pathParams: { id: q.purchaseId } };
            return {
                startDate: q.startDate || q.dateFrom,
                endDate: q.endDate || q.dateTo,
                supplierId: q.supplierId || q.entityId,
                page: q.page,
                limit: q.limit,
                paymentStatus: q.paymentStatus
            };
        }
    },
    {
        id: 'tax',
        description: 'Tax settings.',
        keywords: ['tax', 'vat', 'gst'],
        listPath: '/api/tax/get',
        detailPath: null,
        listQueryMap: () => ({})
    },
    {
        id: 'organization',
        description: 'Organizations.',
        keywords: ['organization', 'company'],
        listPath: '/api/organization/all',
        detailPath: '/api/organization/get/:id',
        detailIdParam: 'id',
        alternatePaths: { check: '/api/organization/check-data/:id', csv_template: '/api/csv-import/template' },
        listQueryMap: (q, sub) => {
            if (sub === 'check' && q.entityId) return { pathKey: 'check', pathParams: { id: q.entityId } };
            if (sub === 'csv_template' || sub === 'import_template') return { pathKey: 'csv_template' };
            return { page: q.page, limit: q.limit, search: q.search };
        }
    },
    {
        id: 'audit',
        description: 'Sale update logs.',
        keywords: ['audit', 'sale log', 'change log'],
        listPath: '/api/sale-update-log/all',
        detailPath: '/api/sale-update-log/get/:logId',
        detailIdParam: 'logId',
        alternatePaths: {
            by_sale: '/api/sale-update-log/sale/:saleId',
            summary: '/api/sale-update-log/summary'
        },
        listQueryMap: (q, sub) => {
            if (sub === 'by_sale' && (q.saleId || q.sale)) {
                return { pathKey: 'by_sale', pathParams: { saleId: q.saleId || q.sale }, page: q.page, limit: q.limit };
            }
            if (sub === 'summary') return { pathKey: 'summary', startDate: q.startDate, endDate: q.endDate };
            return {
                page: q.page,
                limit: q.limit,
                sale: q.sale || q.saleId,
                branch: q.branch,
                updatedBy: q.updatedBy || q.userId,
                startDate: q.startDate,
                endDate: q.endDate,
                minValueChange: q.minValueChange,
                maxValueChange: q.maxValueChange
            };
        }
    },
    {
        id: 'backup',
        description: 'Backups list and file metadata.',
        keywords: ['backup', 'backups'],
        listPath: '/api/backup/',
        detailPath: '/api/backup/:id',
        detailIdParam: 'id',
        listQueryMap: (q) => ({ page: q.page, limit: q.limit })
    },
    {
        id: 'salesman',
        description: 'Salesmen and performance.',
        keywords: ['salesman', 'salesmen'],
        listPath: '/api/salesman/all',
        detailPath: '/api/salesman/get/:id',
        detailIdParam: 'id',
        alternatePaths: { performance: '/api/salesman/performance' },
        listQueryMap: (q, sub) => {
            if (sub === 'performance') {
                return {
                    pathKey: 'performance',
                    timeFrame: q.timeFrame,
                    branchId: q.branchId || q.branch,
                    warehouseId: q.warehouseId || q.warehouse,
                    revenueRange: q.revenueRange,
                    salesRange: q.salesRange,
                    search: q.search || q.entityName
                };
            }
            return { page: q.page, limit: q.limit, search: q.search };
        }
    },
    {
        id: 'agent',
        description: 'Agent chat conversations and messages.',
        keywords: ['conversation', 'chat', 'assistant'],
        listPath: '/api/agent/conversations',
        alternatePaths: {
            messages: '/api/agent/conversations/:id/messages'
        },
        detailPath: '/api/agent/conversations/:id/messages',
        detailIdParam: 'id',
        listQueryMap: (q, sub) => {
            if ((sub === 'messages' || q.conversationId) && q.conversationId) {
                return { pathKey: 'messages', pathParams: { id: q.conversationId } };
            }
            return {};
        }
    }
];

const AI_DOMAINS_BY_ID = AI_DOMAIN_REGISTRY.reduce((acc, d) => {
    acc[d.id] = d;
    return acc;
}, {});

module.exports = {
    AI_DOMAIN_REGISTRY,
    AI_DOMAINS_BY_ID
};
