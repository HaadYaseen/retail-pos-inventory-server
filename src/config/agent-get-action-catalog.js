const GET_ACTION_CATALOG = [
    {
        id: 'user.list',
        method: 'GET',
        path: '/api/user/',
        domain: 'user',
        description: 'List users with role and organization filters.',
        queryParams: ['page', 'limit', 'search', 'role', 'branch', 'warehouse'],
        pathParams: [],
        keywords: ['users', 'team members', 'staff']
    },
    {
        id: 'user.list_non_customers',
        method: 'GET',
        path: '/api/user/non-customers',
        domain: 'user',
        description: 'List users excluding customer accounts.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['non customers', 'staff only']
    },
    {
        id: 'user.get_by_id',
        method: 'GET',
        path: '/api/user/get/:id',
        domain: 'user',
        description: 'Fetch full user profile by user id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['user details', 'user profile']
    },
    {
        id: 'user.get_my_profile',
        method: 'GET',
        path: '/api/user/profile',
        domain: 'user',
        description: 'Fetch the authenticated user profile.',
        queryParams: [],
        pathParams: [],
        keywords: ['my profile', 'my account']
    },
    {
        id: 'product.get_by_id',
        method: 'GET',
        path: '/api/product/get/:id',
        domain: 'product',
        description: 'Fetch product details by product id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['product details']
    },
    {
        id: 'product.get_by_barcode',
        method: 'GET',
        path: '/api/product/getByBarcode/:barcode',
        domain: 'product',
        description: 'Find product using product barcode.',
        queryParams: [],
        pathParams: ['barcode'],
        keywords: ['barcode product', 'scan product']
    },
    {
        id: 'category.get_by_id',
        method: 'GET',
        path: '/api/main-category/get/:id',
        domain: 'category',
        description: 'Fetch main category by category id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['category details']
    },
    {
        id: 'subcategory.get_by_id',
        method: 'GET',
        path: '/api/sub-category/get/:id',
        domain: 'category',
        description: 'Fetch sub category by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['subcategory details']
    },
    {
        id: 'branch.get_by_id',
        method: 'GET',
        path: '/api/branch/get/:id',
        domain: 'branch',
        description: 'Fetch branch details by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['branch details']
    },
    {
        id: 'warehouse.get_by_id',
        method: 'GET',
        path: '/api/warehouse/get/:id',
        domain: 'warehouse',
        description: 'Fetch warehouse details by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['warehouse details']
    },
    {
        id: 'warehouse.list',
        method: 'GET',
        path: '/api/warehouse/all',
        domain: 'warehouse',
        description: 'List all warehouses available to the user.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['warehouses', 'warehouse list']
    },
    {
        id: 'variant.get_by_barcode',
        method: 'GET',
        path: '/api/product-variant/get/:barcode',
        domain: 'variant',
        description: 'Fetch a product variant by barcode.',
        queryParams: [],
        pathParams: ['barcode'],
        keywords: ['variant by barcode']
    },
    {
        id: 'variant.get_by_product_id',
        method: 'GET',
        path: '/api/product-variant/get-by-product-id/:id',
        domain: 'variant',
        description: 'List variants for a given product id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['product variants']
    },
    {
        id: 'variant.get_paginated_barcodes',
        method: 'GET',
        path: '/api/product-variant/get-paginated-barcodes',
        domain: 'variant',
        description: 'Fetch paginated barcode list for product variants.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['barcodes', 'variant barcodes']
    },
    {
        id: 'branch_inventory.get_by_id',
        method: 'GET',
        path: '/api/branch-inventory/get/:id',
        domain: 'inventory',
        description: 'Fetch one branch inventory row by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['branch inventory item']
    },
    {
        id: 'branch_inventory.get_by_branch',
        method: 'GET',
        path: '/api/branch-inventory/branch/:id',
        domain: 'inventory',
        description: 'List inventory for a branch.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: ['id'],
        keywords: ['branch stock', 'branch inventory']
    },
    {
        id: 'branch_inventory.get_paginated',
        method: 'GET',
        path: '/api/branch-inventory/paginated/:id',
        domain: 'inventory',
        description: 'Fetch paginated inventory for branch id.',
        queryParams: ['page', 'limit', 'search', 'dateFrom', 'dateTo'],
        pathParams: ['id'],
        keywords: ['paginated branch inventory']
    },
    {
        id: 'branch_inventory.list_all',
        method: 'GET',
        path: '/api/branch-inventory/all',
        domain: 'inventory',
        description: 'List all branch inventory rows with filters.',
        queryParams: ['page', 'limit', 'search', 'branchIds', 'warehouseIds', 'supplierIds'],
        pathParams: [],
        keywords: ['all branch inventory', 'stock ledger']
    },
    {
        id: 'branch_inventory.get_by_barcode',
        method: 'GET',
        path: '/api/branch-inventory/barcode/:barcode',
        domain: 'inventory',
        description: 'Find branch inventory rows by variant barcode.',
        queryParams: [],
        pathParams: ['barcode'],
        keywords: ['branch barcode stock']
    },
    {
        id: 'warehouse_inventory.get_by_id',
        method: 'GET',
        path: '/api/warehouse-inventory/get/:id',
        domain: 'inventory',
        description: 'Fetch one warehouse inventory row by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['warehouse inventory item']
    },
    {
        id: 'warehouse_inventory.get_by_warehouse',
        method: 'GET',
        path: '/api/warehouse-inventory/warehouse/:id',
        domain: 'inventory',
        description: 'List inventory for one warehouse.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: ['id'],
        keywords: ['warehouse stock']
    },
    {
        id: 'warehouse_inventory.get_paginated',
        method: 'GET',
        path: '/api/warehouse-inventory/paginated/:id',
        domain: 'inventory',
        description: 'Fetch paginated inventory for warehouse id.',
        queryParams: ['page', 'limit', 'search', 'dateFrom', 'dateTo'],
        pathParams: ['id'],
        keywords: ['paginated warehouse inventory']
    },
    {
        id: 'warehouse_inventory.list_all',
        method: 'GET',
        path: '/api/warehouse-inventory/all',
        domain: 'inventory',
        description: 'List all warehouse inventory rows with filters.',
        queryParams: ['page', 'limit', 'search', 'warehouseIds', 'supplierIds'],
        pathParams: [],
        keywords: ['warehouse inventory list', 'warehouse stock ledger']
    },
    {
        id: 'warehouse_inventory.get_by_barcode',
        method: 'GET',
        path: '/api/warehouse-inventory/barcode/:barcode',
        domain: 'inventory',
        description: 'Find warehouse inventory rows by barcode.',
        queryParams: [],
        pathParams: ['barcode'],
        keywords: ['warehouse barcode stock']
    },
    {
        id: 'transfer.get_by_id',
        method: 'GET',
        path: '/api/transfer-inventory/get/:id',
        domain: 'transfer',
        description: 'Fetch transfer record by transfer id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['transfer details']
    },
    {
        id: 'transfer.get_by_warehouse',
        method: 'GET',
        path: '/api/transfer-inventory/warehouse/:id',
        domain: 'transfer',
        description: 'List transfers for warehouse id.',
        queryParams: ['page', 'limit', 'status'],
        pathParams: ['id'],
        keywords: ['warehouse transfers']
    },
    {
        id: 'transfer.get_by_branch',
        method: 'GET',
        path: '/api/transfer-inventory/branch/:id',
        domain: 'transfer',
        description: 'List transfers for branch id.',
        queryParams: ['page', 'limit', 'status'],
        pathParams: ['id'],
        keywords: ['branch transfers']
    },
    {
        id: 'transfer.list_all',
        method: 'GET',
        path: '/api/transfer-inventory/all',
        domain: 'transfer',
        description: 'List all transfers with status and date filters.',
        queryParams: ['page', 'limit', 'status', 'dateFrom', 'dateTo'],
        pathParams: [],
        keywords: ['all transfers']
    },
    {
        id: 'expense.get_by_id',
        method: 'GET',
        path: '/api/expense/get/:id',
        domain: 'expense',
        description: 'Fetch one expense by expense id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['expense details']
    },
    {
        id: 'expense.list_all',
        method: 'GET',
        path: '/api/expense/all',
        domain: 'expense',
        description: 'List expenses with filter options.',
        queryParams: ['page', 'limit', 'type', 'dateFrom', 'dateTo'],
        pathParams: [],
        keywords: ['expenses list']
    },
    {
        id: 'sale.get_by_id',
        method: 'GET',
        path: '/api/sale/get/:id',
        domain: 'sales',
        description: 'Fetch sale invoice by sale id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['sale details', 'invoice details']
    },
    {
        id: 'sale.get_by_custom_id',
        method: 'GET',
        path: '/api/sale/get-by-custom-id/:customSaleId',
        domain: 'sales',
        description: 'Fetch sale using custom sale id.',
        queryParams: [],
        pathParams: ['customSaleId'],
        keywords: ['custom invoice id']
    },
    {
        id: 'sale.list_all',
        method: 'GET',
        path: '/api/sale/all',
        domain: 'sales',
        description:
            'List all sales (invoices) with pagination. Optional paymentStatus: paid, unpaid, partially_paid, or all. Defaults: page=1, limit=50.',
        queryParams: [
            'page',
            'limit',
            'search',
            'dateFrom',
            'dateTo',
            'customerId',
            'paymentStatus',
            'timeFrame',
            'startDate',
            'endDate',
            'branch',
            'warehouse',
            'sortBy',
            'sortOrder'
        ],
        pathParams: [],
        keywords: ['sales list', 'invoices list', 'paid invoices', 'unpaid invoices', 'invoice list']
    },
    {
        id: 'salesman.list_all',
        method: 'GET',
        path: '/api/salesman/all',
        domain: 'salesman',
        description: 'List all salesmen.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['salesman list']
    },
    {
        id: 'salesman.get_performance',
        method: 'GET',
        path: '/api/salesman/performance',
        domain: 'salesman',
        description: 'Get salesman performance report.',
        queryParams: ['salesmanId', 'dateFrom', 'dateTo'],
        pathParams: [],
        keywords: ['salesman performance']
    },
    {
        id: 'salesman.get_by_id',
        method: 'GET',
        path: '/api/salesman/get/:id',
        domain: 'salesman',
        description: 'Fetch salesman details by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['salesman details']
    },
    {
        id: 'customer.list_paginated',
        method: 'GET',
        path: '/api/customer/get-paginated-customers',
        domain: 'customer',
        description: 'List customers with pagination and filters.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['customers list', 'customer pagination']
    },
    {
        id: 'customer.list_all',
        method: 'GET',
        path: '/api/customer/all',
        domain: 'customer',
        description: 'List customers with credit and debt summary.',
        queryParams: ['search'],
        pathParams: [],
        keywords: ['all customers', 'customer balances']
    },
    {
        id: 'customer.purchase_history',
        method: 'GET',
        path: '/api/customer/purchase-history',
        domain: 'customer',
        description: 'Get customer purchase history and totals.',
        queryParams: ['page', 'limit', 'search', 'sortBy', 'sortOrder'],
        pathParams: [],
        keywords: ['customer purchase history']
    },
    {
        id: 'supplier.list_all',
        method: 'GET',
        path: '/api/supplier/all',
        domain: 'supplier',
        description: 'List suppliers with search and pagination.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['suppliers list']
    },
    {
        id: 'supplier.list_dropdown',
        method: 'GET',
        path: '/api/supplier/dropdown',
        domain: 'supplier',
        description: 'Get suppliers in compact dropdown format.',
        queryParams: ['search'],
        pathParams: [],
        keywords: ['supplier dropdown']
    },
    {
        id: 'supplier.get_by_id',
        method: 'GET',
        path: '/api/supplier/get/:id',
        domain: 'supplier',
        description: 'Fetch supplier by supplier id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['supplier details']
    },
    {
        id: 'supplier_payment.summary_all',
        method: 'GET',
        path: '/api/supplier-payment/payment-summary',
        domain: 'supplier_payment',
        description: 'Get payment summaries for all suppliers.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['supplier payment summary']
    },
    {
        id: 'supplier_payment.summary_by_supplier',
        method: 'GET',
        path: '/api/supplier-payment/payment-summary/:id',
        domain: 'supplier_payment',
        description: 'Get payment summary for one supplier.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['supplier summary']
    },
    {
        id: 'supplier_payment.history_by_supplier',
        method: 'GET',
        path: '/api/supplier-payment/payment-history/:id',
        domain: 'supplier_payment',
        description: 'Get detailed supplier payment history.',
        queryParams: ['page', 'limit'],
        pathParams: ['id'],
        keywords: ['supplier payment history']
    },
    {
        id: 'supplier_payment.statement_ledger',
        method: 'GET',
        path: '/api/supplier-payment/statement-ledger/:id',
        domain: 'supplier_payment',
        description: 'Get supplier statement ledger.',
        queryParams: ['dateFrom', 'dateTo'],
        pathParams: ['id'],
        keywords: ['supplier ledger']
    },
    {
        id: 'supplier_payment.outstanding_balances',
        method: 'GET',
        path: '/api/supplier-payment/outstanding-balances',
        domain: 'supplier_payment',
        description: 'List suppliers with outstanding balances.',
        queryParams: ['page', 'limit'],
        pathParams: [],
        keywords: ['supplier outstanding']
    },
    {
        id: 'supplier_payment.pending_payments',
        method: 'GET',
        path: '/api/supplier-payment/pending-payments/:id',
        domain: 'supplier_payment',
        description: 'Get pending supplier payments.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['supplier pending payments']
    },
    {
        id: 'supplier_payment.available_credits',
        method: 'GET',
        path: '/api/supplier-payment/available-credits/:id',
        domain: 'supplier_payment',
        description: 'Get available supplier credits.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['supplier credits']
    },
    {
        id: 'supplier_payment.purchase_items',
        method: 'GET',
        path: '/api/supplier-payment/purchase-items/:id',
        domain: 'supplier_payment',
        description: 'Get purchasable items for supplier payment operations.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['supplier purchase items']
    },
    {
        id: 'customer_payment.summary_all',
        method: 'GET',
        path: '/api/customer-payment/payment-summary',
        domain: 'customer_payment',
        description: 'Get payment summaries for all customers.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['customer payment summary']
    },
    {
        id: 'customer_payment.summary_by_customer',
        method: 'GET',
        path: '/api/customer-payment/payment-summary/:id',
        domain: 'customer_payment',
        description: 'Get payment summary for one customer.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['customer payment summary']
    },
    {
        id: 'customer_payment.history_by_customer',
        method: 'GET',
        path: '/api/customer-payment/payment-history/:id',
        domain: 'customer_payment',
        description: 'Get detailed payment history for a customer.',
        queryParams: ['page', 'limit'],
        pathParams: ['id'],
        keywords: ['customer payment history']
    },
    {
        id: 'customer_payment.statement_ledger',
        method: 'GET',
        path: '/api/customer-payment/statement-ledger/:id',
        domain: 'customer_payment',
        description: 'Get customer statement ledger.',
        queryParams: ['dateFrom', 'dateTo'],
        pathParams: ['id'],
        keywords: ['customer ledger']
    },
    {
        id: 'customer_payment.outstanding_balances',
        method: 'GET',
        path: '/api/customer-payment/outstanding-balances',
        domain: 'customer_payment',
        description: 'List customers with outstanding balances.',
        queryParams: ['page', 'limit'],
        pathParams: [],
        keywords: ['customer outstanding']
    },
    {
        id: 'customer_payment.pending_payments',
        method: 'GET',
        path: '/api/customer-payment/pending-payments/:id',
        domain: 'customer_payment',
        description: 'Get pending customer payments.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['pending customer payments']
    },
    {
        id: 'customer_payment.available_credits',
        method: 'GET',
        path: '/api/customer-payment/available-credits/:id',
        domain: 'customer_payment',
        description: 'Get available customer credits.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['customer credits']
    },
    {
        id: 'customer_payment.sale_items',
        method: 'GET',
        path: '/api/customer-payment/sale-items/:id',
        domain: 'customer_payment',
        description: 'Get sale line items linked to a sale.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['sale items']
    },
    {
        id: 'customer_payment.by_sale',
        method: 'GET',
        path: '/api/customer-payment/by-sale/:id',
        domain: 'customer_payment',
        description: 'Get payment records for a sale id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['payment by sale']
    },
    {
        id: 'customer_payment.customer_sales',
        method: 'GET',
        path: '/api/customer-payment/customer-sales/:id',
        domain: 'customer_payment',
        description: 'Get customer sales for settlement selection.',
        queryParams: ['page', 'limit'],
        pathParams: ['id'],
        keywords: ['customer sales']
    },
    {
        id: 'customer_payment.payment_details',
        method: 'GET',
        path: '/api/customer-payment/payment-details/:id',
        domain: 'customer_payment',
        description: 'Get details for one customer payment entry.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['payment details']
    },
    {
        id: 'customer_credit_debt.credits_by_customer',
        method: 'GET',
        path: '/api/customer-credit-debt/credits/:id',
        domain: 'customer_credit_debt',
        description: 'Get credit records for a customer.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['customer credits']
    },
    {
        id: 'customer_credit_debt.debts_by_customer',
        method: 'GET',
        path: '/api/customer-credit-debt/debts/:id',
        domain: 'customer_credit_debt',
        description: 'Get debt records for a customer.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['customer debts']
    },
    {
        id: 'customer_credit_debt.customers_with_credits',
        method: 'GET',
        path: '/api/customer-credit-debt/customers/credits',
        domain: 'customer_credit_debt',
        description: 'List customers who currently have credits.',
        queryParams: ['page', 'limit', 'status'],
        pathParams: [],
        keywords: ['customers with credits']
    },
    {
        id: 'customer_credit_debt.customers_with_debts',
        method: 'GET',
        path: '/api/customer-credit-debt/customers/debts',
        domain: 'customer_credit_debt',
        description: 'List customers who currently have debts.',
        queryParams: ['page', 'limit', 'status'],
        pathParams: [],
        keywords: ['customers with debts']
    },
    {
        id: 'customer_credit_debt.summary',
        method: 'GET',
        path: '/api/customer-credit-debt/summary',
        domain: 'customer_credit_debt',
        description: 'Get credit and debt summary totals.',
        queryParams: [],
        pathParams: [],
        keywords: ['credit debt summary']
    },
    {
        id: 'customer_accounting.ledger_by_customer',
        method: 'GET',
        path: '/api/customer-accounting/ledger/:id',
        domain: 'customer_accounting',
        description: 'Get accounting ledger for a customer.',
        queryParams: ['dateFrom', 'dateTo'],
        pathParams: ['id'],
        keywords: ['customer accounting ledger']
    },
    {
        id: 'customer_accounting.ledgers_all',
        method: 'GET',
        path: '/api/customer-accounting/ledgers',
        domain: 'customer_accounting',
        description: 'Get accounting ledgers for all customers.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['all customer ledgers']
    },
    {
        id: 'customer_accounting.sales_data',
        method: 'GET',
        path: '/api/customer-accounting/sales-accounting',
        domain: 'customer_accounting',
        description:
            'Sales accounting with COGS. Query: startDate, endDate (ISO), customerId, page, limit, paymentStatus (paid, unpaid, partially_paid, all).',
        queryParams: ['startDate', 'endDate', 'customerId', 'page', 'limit', 'paymentStatus'],
        pathParams: [],
        keywords: ['sales accounting', 'customer invoices', 'paid sales', 'unpaid sales']
    },
    {
        id: 'customer_accounting.inventory_summary',
        method: 'GET',
        path: '/api/customer-accounting/inventory-accounting',
        domain: 'customer_accounting',
        description: 'Get inventory accounting summary for customer side.',
        queryParams: ['dateFrom', 'dateTo'],
        pathParams: [],
        keywords: ['customer inventory accounting']
    },
    {
        id: 'customer_accounting.receivables_aging',
        method: 'GET',
        path: '/api/customer-accounting/receivables-aging',
        domain: 'customer_accounting',
        description: 'Get accounts receivable aging report.',
        queryParams: ['asOfDate'],
        pathParams: [],
        keywords: ['receivables aging']
    },
    {
        id: 'customer_accounting.sale_journal_entries',
        method: 'GET',
        path: '/api/customer-accounting/sale/:id/journal-entries',
        domain: 'customer_accounting',
        description: 'Get journal entries for one sale.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['sale journal entries']
    },
    {
        id: 'supplier_accounting.ledger_by_supplier',
        method: 'GET',
        path: '/api/supplier-accounting/ledger/:id',
        domain: 'supplier_accounting',
        description: 'Get accounting ledger for supplier.',
        queryParams: ['dateFrom', 'dateTo'],
        pathParams: ['id'],
        keywords: ['supplier accounting ledger']
    },
    {
        id: 'supplier_accounting.ledgers_all',
        method: 'GET',
        path: '/api/supplier-accounting/ledgers',
        domain: 'supplier_accounting',
        description: 'Get accounting ledgers for all suppliers.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['all supplier ledgers']
    },
    {
        id: 'supplier_accounting.purchases_data',
        method: 'GET',
        path: '/api/supplier-accounting/purchases-accounting',
        domain: 'supplier_accounting',
        description:
            'List purchases with accounting (cost, payments, returns). Query: startDate, endDate (ISO), supplierId, page, limit, paymentStatus (paid, unpaid, partially_paid, all).',
        queryParams: ['startDate', 'endDate', 'supplierId', 'page', 'limit', 'paymentStatus'],
        pathParams: [],
        keywords: ['purchases accounting', 'supplier purchases', 'unpaid purchases', 'paid purchases']
    },
    {
        id: 'supplier_accounting.inventory_summary',
        method: 'GET',
        path: '/api/supplier-accounting/inventory-accounting',
        domain: 'supplier_accounting',
        description: 'Get inventory accounting summary for supplier side.',
        queryParams: ['dateFrom', 'dateTo'],
        pathParams: [],
        keywords: ['supplier inventory accounting']
    },
    {
        id: 'supplier_accounting.payables_aging',
        method: 'GET',
        path: '/api/supplier-accounting/payables-aging',
        domain: 'supplier_accounting',
        description: 'Get accounts payable aging report.',
        queryParams: ['asOfDate'],
        pathParams: [],
        keywords: ['payables aging']
    },
    {
        id: 'supplier_accounting.purchase_journal_entries',
        method: 'GET',
        path: '/api/supplier-accounting/purchase/:id/journal-entries',
        domain: 'supplier_accounting',
        description: 'Get journal entries for one purchase.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['purchase journal entries']
    },
    { id: 'tax.get_settings', method: 'GET', path: '/api/tax/get', domain: 'tax', description: 'Fetch tax configuration settings.', queryParams: [], pathParams: [], keywords: ['tax settings'] },
    {
        id: 'sale_update_log.list_all',
        method: 'GET',
        path: '/api/sale-update-log/all',
        domain: 'audit',
        description: 'List all sale update logs.',
        queryParams: ['page', 'limit', 'saleId', 'userId'],
        pathParams: [],
        keywords: ['sale logs']
    },
    {
        id: 'sale_update_log.list_by_sale',
        method: 'GET',
        path: '/api/sale-update-log/sale/:saleId',
        domain: 'audit',
        description: 'List update logs for one sale.',
        queryParams: ['page', 'limit'],
        pathParams: ['saleId'],
        keywords: ['logs by sale']
    },
    {
        id: 'sale_update_log.get_by_id',
        method: 'GET',
        path: '/api/sale-update-log/get/:logId',
        domain: 'audit',
        description: 'Fetch one sale update log by id.',
        queryParams: [],
        pathParams: ['logId'],
        keywords: ['log details']
    },
    {
        id: 'sale_update_log.summary',
        method: 'GET',
        path: '/api/sale-update-log/summary',
        domain: 'audit',
        description: 'Get sale update log statistics.',
        queryParams: ['dateFrom', 'dateTo'],
        pathParams: [],
        keywords: ['log summary']
    },
    {
        id: 'backup.list_all',
        method: 'GET',
        path: '/api/backup/',
        domain: 'backup',
        description: 'List all generated backups.',
        queryParams: ['page', 'limit'],
        pathParams: [],
        keywords: ['backups list']
    },
    {
        id: 'backup.get_by_id',
        method: 'GET',
        path: '/api/backup/:id',
        domain: 'backup',
        description: 'Fetch backup metadata by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['backup details']
    },
    {
        id: 'organization.list_all',
        method: 'GET',
        path: '/api/organization/all',
        domain: 'organization',
        description: 'List all organizations.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['organizations']
    },
    {
        id: 'organization.get_by_id',
        method: 'GET',
        path: '/api/organization/get/:id',
        domain: 'organization',
        description: 'Fetch organization details by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['organization details']
    },
    {
        id: 'organization.check_data',
        method: 'GET',
        path: '/api/organization/check-data/:id',
        domain: 'organization',
        description: 'Check organization data health and references.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['organization check']
    },
    {
        id: 'system_roles.permissions',
        method: 'GET',
        path: '/api/system-roles/permissions',
        domain: 'system_roles',
        description: 'List all available permission keys.',
        queryParams: [],
        pathParams: [],
        keywords: ['permissions list']
    },
    {
        id: 'system_roles.list_all',
        method: 'GET',
        path: '/api/system-roles/',
        domain: 'system_roles',
        description: 'List all system roles.',
        queryParams: ['page', 'limit', 'search'],
        pathParams: [],
        keywords: ['roles list']
    },
    {
        id: 'system_roles.get_by_id',
        method: 'GET',
        path: '/api/system-roles/:id',
        domain: 'system_roles',
        description: 'Fetch one role by id.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['role details']
    },
    {
        id: 'csv_import.template',
        method: 'GET',
        path: '/api/csv-import/template',
        domain: 'csv',
        description: 'Download CSV import template.',
        queryParams: [],
        pathParams: [],
        keywords: ['csv template']
    },
    {
        id: 'agent.conversations',
        method: 'GET',
        path: '/api/agent/conversations',
        domain: 'agent',
        description: 'List agent chat conversations.',
        queryParams: [],
        pathParams: [],
        keywords: ['chat conversations']
    },
    {
        id: 'agent.messages_by_conversation',
        method: 'GET',
        path: '/api/agent/conversations/:id/messages',
        domain: 'agent',
        description: 'Fetch messages for one agent conversation.',
        queryParams: [],
        pathParams: ['id'],
        keywords: ['chat history', 'conversation messages']
    }
];

const DOMAIN_SYNONYMS = {
    user: ['user', 'users', 'staff', 'team', 'employee', 'employees'],
    product: ['product', 'products', 'item', 'items', 'goods'],
    category: ['category', 'categories', 'group', 'type'],
    branch: ['branch', 'branches', 'shop', 'outlet'],
    warehouse: ['warehouse', 'warehouses', 'godown', 'store'],
    inventory: ['inventory', 'stock', 'stocks', 'ledger', 'availability'],
    transfer: ['transfer', 'movement', 'dispatch', 'receive'],
    expense: ['expense', 'expenses', 'cost', 'costs', 'spending'],
    sales: ['sale', 'sales', 'invoice', 'invoices', 'billing'],
    customer: ['customer', 'customers', 'client', 'clients', 'buyer', 'buyers'],
    supplier: ['supplier', 'suppliers', 'suppler', 'supplers', 'suplier', 'supliers', 'vendor', 'vendors'],
    supplier_payment: ['supplier payment', 'vendor payment', 'payable', 'dues'],
    customer_payment: ['customer payment', 'receivable', 'collection', 'payment'],
    customer_credit_debt: ['credit', 'debt', 'loan', 'outstanding', 'balance'],
    customer_accounting: ['customer accounting', 'receivable ledger', 'customer ledger'],
    supplier_accounting: ['supplier accounting', 'payable ledger', 'supplier ledger'],
    tax: ['tax', 'vat', 'gst', 'sales tax'],
    audit: ['audit', 'log', 'history', 'activity'],
    backup: ['backup', 'restore', 'snapshot'],
    organization: ['organization', 'company', 'tenant', 'business'],
    system_roles: ['role', 'roles', 'permission', 'permissions', 'access'],
    csv: ['csv', 'template', 'import file'],
    agent: ['chat', 'conversation', 'assistant', 'messages']
};

const GLOBAL_INTENT_KEYWORDS = ['show', 'list', 'get', 'fetch', 'find', 'search', 'view', 'open', 'display', 'check', 'details', 'history', 'summary', 'ledger', 'report'];

/** Dropped from description-derived scoring keywords — avoids every action matching "to", "a", "and", etc. */
const DESCRIPTION_SCORING_STOPWORDS = new Set([
    'a',
    'an',
    'the',
    'to',
    'of',
    'in',
    'on',
    'at',
    'by',
    'for',
    'with',
    'from',
    'into',
    'and',
    'or',
    'but',
    'if',
    'as',
    'is',
    'it',
    'be',
    'are',
    'was',
    'were',
    'been',
    'has',
    'have',
    'had',
    'do',
    'does',
    'did',
    'not',
    'no',
    'all',
    'any',
    'can',
    'may',
    'will',
    'just',
    'that',
    'this',
    'these',
    'those',
    'one',
    'linked',
    'using',
    'use',
    'used'
]);

const normalizeToken = (value = '') =>
    String(value)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

const uniqueTokens = (values = []) => {
    const set = new Set();
    values.forEach((value) => {
        const token = normalizeToken(value);
        if (token) set.add(token);
    });
    return Array.from(set);
};

const deriveKeywordsFromPath = (path = '') =>
    String(path)
        .split('/')
        .map((part) => part.replace(/[:_-]/g, ' '))
        .map((part) => normalizeToken(part))
        .filter(Boolean)
        .filter((part) => !['api', 'get', 'all', 'id', 'by'].includes(part));

const deriveKeywordsFromId = (id = '') =>
    String(id)
        .split('.')
        .flatMap((part) => part.split('_'))
        .map((part) => normalizeToken(part))
        .filter(Boolean);

const buildDemoRowForDomain = (domain = 'record') => {
    const base = {
        id: `${domain}_id_demo_001`,
        name: `${domain} name demo`,
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z'
    };
    if (domain.includes('inventory')) {
        return {
            ...base,
            sku: 'SKU-DEMO-001',
            barcode: '1234567890123',
            quantity: 25,
            unitCost: 350
        };
    }
    if (domain.includes('sale') || domain.includes('sales')) {
        return {
            ...base,
            invoiceNo: 'INV-DEMO-001',
            customerName: 'Demo Customer',
            totalAmount: 12500,
            paymentStatus: 'paid'
        };
    }
    if (domain.includes('supplier')) {
        return {
            ...base,
            supplierName: 'Demo Supplier',
            phone: '+92-300-0000000',
            balance: 15000
        };
    }
    if (domain.includes('customer')) {
        return {
            ...base,
            customerName: 'Demo Customer',
            phone: '+92-300-1111111',
            receivable: 9000
        };
    }
    return base;
};

const buildDemoDataForAction = (action) => {
    const pathParams = Array.isArray(action.pathParams) ? action.pathParams : [];
    const queryParams = Array.isArray(action.queryParams) ? action.queryParams : [];
    const sampleQuery = queryParams.slice(0, 3).reduce((acc, key, idx) => {
        acc[key] = idx === 0 ? 'sample' : idx + 1;
        return acc;
    }, {});

    const samplePathParams = pathParams.reduce((acc, key) => {
        acc[key] = `demo_${key}`;
        return acc;
    }, {});

    const isListLike = /(list|all|paginated|history|ledger|summary|balances|credits|debts|conversations|messages)/i.test(action.id);
    if (isListLike) {
        return {
            type: 'array_response',
            requestExample: {
                pathParams: samplePathParams,
                query: sampleQuery
            },
            responseExample: {
                status: true,
                page: 1,
                limit: 20,
                total: 2,
                data: [buildDemoRowForDomain(action.domain), buildDemoRowForDomain(action.domain)]
            }
        };
    }

    return {
        type: 'object_response',
        requestExample: {
            pathParams: samplePathParams,
            query: sampleQuery
        },
        responseExample: {
            status: true,
            data: buildDemoRowForDomain(action.domain)
        }
    };
};

const buildEnhancedAction = (action) => {
    const domainSynonyms = DOMAIN_SYNONYMS[action.domain] || [];
    const rawKeywords = Array.isArray(action.keywords) ? action.keywords : [];
    const derivedPathKeywords = deriveKeywordsFromPath(action.path);
    const derivedIdKeywords = deriveKeywordsFromId(action.id);
    const descriptionTokens = normalizeToken(action.description)
        .split(' ')
        .filter(Boolean)
        .filter((w) => w.length > 2 && !DESCRIPTION_SCORING_STOPWORDS.has(w));

    // Do not attach GLOBAL_INTENT_KEYWORDS to every action — it makes unrelated routes win on generic words.
    const aiKeywords = uniqueTokens([...rawKeywords, ...domainSynonyms, ...derivedPathKeywords, ...derivedIdKeywords, ...descriptionTokens]);

    return {
        ...action,
        aiKeywords,
        demoData: buildDemoDataForAction(action)
    };
};

const ENHANCED_GET_ACTION_CATALOG = GET_ACTION_CATALOG.map(buildEnhancedAction);

const GET_ACTIONS_BY_ID = ENHANCED_GET_ACTION_CATALOG.reduce((acc, action) => {
    acc[action.id] = action;
    return acc;
}, {});

const GET_ACTION_PROMPT_HINTS = ENHANCED_GET_ACTION_CATALOG.map((action) => `- ${action.id}: ${action.description} (${action.path}) | keywords: ${action.aiKeywords.slice(0, 12).join(', ')}`).join(
    '\n'
);

module.exports = {
    GET_ACTION_CATALOG: ENHANCED_GET_ACTION_CATALOG,
    GET_ACTIONS_BY_ID,
    GET_ACTION_PROMPT_HINTS
};
