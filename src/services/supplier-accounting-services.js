const Supplier = require('../models/supplier');
const Purchase = require('../models/purchase-model');
const AppliedCredit = require('../models/applied-credit-model');
const InventoryPayment = require('../models/inventory-payment-model');
const PurchaseReturn = require('../models/purchase-return-model');
const Stock = require('../models/stock-model');
const Variant = require('../models/variant-model');
const Product = require('../models/product-model');

/**
 * Get accounting-standard supplier ledger with proper sign conventions
 * Accounts Payable: Positive = We owe supplier (standard accounting)
 * Supplier Credit Balance: Positive = Supplier owes us (from returns)
 */
const getSupplierAccountingLedger = async (supplierId, organizationId) => {
    const supplier = await Supplier.findById(supplierId);
    if (!supplier) throw new Error('Supplier not found');

    // Get all purchases
    const purchases = await Purchase.find({
        supplier: supplierId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('warehouse branch')
    .sort({ createdAt: -1 });

    // Get all payments
    const payments = await InventoryPayment.find({
        supplier: supplierId,
        organization: organizationId,
        isDeleted: false,
        type: 'payment'
    })
    .populate('purchase')
    .sort({ createdAt: -1 });

    // Get all returns
    const purchaseReturns = await PurchaseReturn.find({
        purchase: { $in: purchases.map(p => p._id) },
        organization: organizationId
    })
    .populate('purchase stock')
    .sort({ createdAt: -1 });

    // Get all applied credits
    const appliedCredits = await AppliedCredit.find({
        supplier: supplierId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('purchase return appliedToPurchase')
    .populate('addedBy', 'name')
    .sort({ createdAt: -1 });

    // Calculate in accounting-standard format
    // Accounts Payable = Outstanding purchase amounts (we owe them)
    const accountsPayable = purchases.reduce((sum, purchase) => sum + (purchase.remainingAmount || 0), 0);
    
    // Supplier Credit Balance = Available credits from returns (they owe us)
    const supplierCreditBalance = appliedCredits
        .filter(credit => credit.status === 'available' || credit.status === 'partiallyApplied')
        .reduce((sum, credit) => sum + credit.remainingCredit, 0);

    // Net Payable = AP - Credit Balance (standard accounting: positive = we owe them)
    const netPayable = accountsPayable - supplierCreditBalance;

    // Total purchases (cost basis)
    const totalPurchases = purchases.reduce((sum, p) => sum + (p.totalAmount || 0), 0);

    // Total payments made
    const totalPaymentsMade = payments.reduce((sum, p) => sum + (p.paidAmount || 0), 0);

    // Total returns value
    const totalReturns = purchaseReturns.reduce((sum, r) => sum + (r.returnPrice || 0), 0);

    return {
        supplier: {
            _id: supplier._id,
            name: supplier.name,
            companyName: supplier.companyName,
            phone: supplier.phone,
            email: supplier.email
        },
        accountingSummary: {
            // Accounts Payable (Liability) - Positive means we owe supplier
            accountsPayable: accountsPayable,
            // Supplier Credit Balance (Asset) - Positive means supplier owes us
            supplierCreditBalance: supplierCreditBalance,
            // Net Payable Position - Positive = we owe them, Negative = they owe us
            netPayable: netPayable,
            // Total Purchases (Expense/Cost)
            totalPurchases: totalPurchases,
            // Total Payments Made (Cash/AP reduction)
            totalPaymentsMade: totalPaymentsMade,
            // Total Returns (Credit/Reduction in AP)
            totalReturns: totalReturns,
            // Outstanding Amount (same as AP for clarity)
            outstandingAmount: accountsPayable
        },
        transactions: {
            purchases: purchases.map(p => ({
                _id: p._id,
                referenceNumber: p.referenceNumber,
                date: p.createdAt,
                totalAmount: p.totalAmount || 0,
                paid: p.paidAmount || 0,
                outstanding: p.remainingAmount || 0,
                paymentStatus: p.paymentStatus,
                location: p.warehouse || p.branch,
                locationType: p.warehouse ? 'warehouse' : 'branch',
                paymentDueDate: p.paymentDueDate
            })),
            payments: payments.map(payment => ({
                _id: payment._id,
                date: payment.createdAt,
                amount: payment.paidAmount,
                paymentMethod: payment.paymentMethod,
                purchaseRef: payment.purchase?.referenceNumber || 'N/A'
            })),
            returns: purchaseReturns.map(ret => ({
                _id: ret._id,
                date: ret.returnDate || ret.createdAt,
                returnQuantity: ret.returnQuantity,
                returnPrice: ret.returnPrice,
                purchaseRef: ret.purchase?.referenceNumber || 'N/A'
            })),
            credits: appliedCredits.map(credit => ({
                _id: credit._id,
                date: credit.createdAt,
                creditAmount: credit.creditAmount,
                remainingCredit: credit.remainingCredit,
                appliedAmount: credit.appliedAmount,
                status: credit.status,
                sourcePurchaseRef: credit.purchase?.referenceNumber || 'N/A',
                returnId: credit.return?._id || null
            }))
        }
    };
};

/**
 * Get all suppliers with accounting-standard ledger summaries
 */
const getAllSuppliersAccountingLedger = async (organizationId, options = {}) => {
    const {
        search = '',
        status = 'all',
        limit = 50,
        page = 1
    } = options;

    const skip = (page - 1) * limit;

    let query = {
        organization: organizationId,
        isDeleted: false
    };

    if (search) {
        query.$or = [
            { name: { $regex: search, $options: 'i' } },
            { companyName: { $regex: search, $options: 'i' } },
            { phone: { $regex: search, $options: 'i' } }
        ];
    }

    if (status !== 'all') {
        query.isActive = status === 'active';
    }

    const suppliers = await Supplier.find(query)
        .sort({ updatedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit);

    const totalSuppliers = await Supplier.countDocuments(query);

    const suppliersWithLedgers = await Promise.all(
        suppliers.map(async (supplier) => {
            try {
                const ledger = await getSupplierAccountingLedger(supplier._id, organizationId);
                return {
                    supplier: {
                        _id: supplier._id,
                        name: supplier.name,
                        companyName: supplier.companyName,
                        phone: supplier.phone,
                        isActive: supplier.isActive,
                        isPreferred: supplier.isPreferred
                    },
                    accountingSummary: ledger.accountingSummary,
                    error: null
                };
            } catch (error) {
                return {
                    supplier: {
                        _id: supplier._id,
                        name: supplier.name,
                        companyName: supplier.companyName,
                        phone: supplier.phone,
                        isActive: supplier.isActive,
                        isPreferred: supplier.isPreferred
                    },
                    accountingSummary: null,
                    error: error.message
                };
            }
        })
    );

    return {
        suppliers: suppliersWithLedgers,
        pagination: {
            total: totalSuppliers,
            page,
            limit,
            totalPages: Math.ceil(totalSuppliers / limit)
        }
    };
};

/**
 * Get purchases accounting data with inventory cost basis
 * Shows purchase cost, payments made, returns, and net payable
 */
const getPurchasesAccountingData = async (organizationId, options = {}) => {
    const {
        startDate,
        endDate,
        supplierId,
        limit = 50,
        page = 1,
        paymentStatus
    } = options;

    const skip = (page - 1) * limit;

    let dateFilter = {};
    if (startDate || endDate) {
        dateFilter.createdAt = {};
        if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
        if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    let query = {
        organization: organizationId,
        isDeleted: false,
        ...dateFilter
    };

    if (supplierId) {
        query.supplier = supplierId;
    }

    const ps = paymentStatus != null && String(paymentStatus).trim() !== '' ? String(paymentStatus).trim() : 'all';
    if (ps.toLowerCase() !== 'all') {
        query.paymentStatus = ps;
    }

    // Get purchases
    const purchases = await Purchase.find(query)
        .populate('supplier', 'name companyName phone')
        .populate('warehouse branch')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

    const totalPurchases = await Purchase.countDocuments(query);

    // Get returns for these purchases
    const purchaseIds = purchases.map(p => p._id);
    const returns = await PurchaseReturn.find({
        purchase: { $in: purchaseIds },
        organization: organizationId
    })
    .populate('purchase')
    .lean();

    // Group returns by purchase
    const returnsByPurchase = {};
    returns.forEach(ret => {
        const purchaseId = ret.purchase._id.toString();
        if (!returnsByPurchase[purchaseId]) {
            returnsByPurchase[purchaseId] = [];
        }
        returnsByPurchase[purchaseId].push(ret);
    });

    // Get payments for these purchases
    const payments = await InventoryPayment.find({
        purchase: { $in: purchaseIds },
        organization: organizationId,
        isDeleted: false,
        type: 'payment'
    })
    .lean();

    // Group payments by purchase
    const paymentsByPurchase = {};
    payments.forEach(payment => {
        const purchaseId = payment.purchase?.toString();
        if (purchaseId) {
            if (!paymentsByPurchase[purchaseId]) {
                paymentsByPurchase[purchaseId] = [];
            }
            paymentsByPurchase[purchaseId].push(payment);
        }
    });

    // Get stock records to calculate actual inventory cost
    const purchasesWithAccounting = await Promise.all(
        purchases.map(async (purchase) => {
            // Get stock records created from this purchase to calculate actual cost
            const stockRecords = await Stock.find({
                purchase: purchase._id,
                organization: organizationId,
                isDeleted: false
            }).lean();

            // Calculate actual inventory cost from stock records
            let totalInventoryCost = 0;
            const inventoryItems = [];

            for (const stock of stockRecords) {
                const stockCost = stock.quantity * (stock.pricePerUnit || stock.price / stock.quantity);
                totalInventoryCost += stockCost;

                // Get product info
                let productName = 'Unknown Product';
                if (stock.barcode) {
                    const Barcode = require('../models/barcode-model');
                    const Variant = require('../models/variant-model');
                    const Product = require('../models/product-model');
                    
                    const barcodeDoc = await Barcode.findById(stock.barcode).lean();
                    if (barcodeDoc) {
                        if (barcodeDoc.variant) {
                            const variantDoc = await Variant.findById(barcodeDoc.variant).populate('product').lean();
                            if (variantDoc && variantDoc.product) {
                                productName = variantDoc.product.name;
                            }
                        } else if (barcodeDoc.product) {
                            const productDoc = await Product.findById(barcodeDoc.product).lean();
                            if (productDoc) {
                                productName = productDoc.name;
                            }
                        }
                    }
                }

                inventoryItems.push({
                    stockId: stock._id,
                    quantity: stock.quantity,
                    cost: stockCost,
                    costPerUnit: stock.pricePerUnit || (stock.price / stock.quantity),
                    productName: productName
                });
            }

            // Calculate returns for this purchase
            const purchaseReturns = returnsByPurchase[purchase._id.toString()] || [];
            const totalReturns = purchaseReturns.reduce((sum, r) => sum + (r.returnPrice || 0), 0);

            // Calculate payments for this purchase
            const purchasePayments = paymentsByPurchase[purchase._id.toString()] || [];
            const totalPayments = purchasePayments.reduce((sum, p) => sum + (p.paidAmount || 0), 0);

            // Net cost = Purchase Amount - Returns
            const netCost = (purchase.totalAmount || 0) - totalReturns;

            // Outstanding = Net Cost - Payments
            const outstanding = Math.max(0, netCost - totalPayments);

            return {
                _id: purchase._id,
                referenceNumber: purchase.referenceNumber,
                date: purchase.createdAt,
                supplier: {
                    _id: purchase.supplier._id,
                    name: purchase.supplier.name,
                    companyName: purchase.supplier.companyName,
                    phone: purchase.supplier.phone
                },
                totalAmount: purchase.totalAmount || 0,
                inventoryCost: totalInventoryCost, // Actual cost basis from stock
                returns: totalReturns,
                netCost: netCost,
                paid: totalPayments,
                outstanding: outstanding,
                paymentStatus: purchase.paymentStatus,
                location: purchase.warehouse || purchase.branch,
                locationType: purchase.warehouse ? 'warehouse' : 'branch',
                paymentDueDate: purchase.paymentDueDate,
                inventoryItems: inventoryItems
            };
        })
    );

    // Calculate aggregate totals
    const totals = purchasesWithAccounting.reduce((acc, purchase) => {
        acc.totalPurchases += purchase.totalAmount;
        acc.totalInventoryCost += purchase.inventoryCost;
        acc.totalReturns += purchase.returns;
        acc.totalNetCost += purchase.netCost;
        acc.totalPaid += purchase.paid;
        acc.totalOutstanding += purchase.outstanding;
        return acc;
    }, {
        totalPurchases: 0,
        totalInventoryCost: 0,
        totalReturns: 0,
        totalNetCost: 0,
        totalPaid: 0,
        totalOutstanding: 0
    });

    return {
        purchases: purchasesWithAccounting,
        totals: totals,
        pagination: {
            total: totalPurchases,
            page,
            limit,
            totalPages: Math.ceil(totalPurchases / limit)
        }
    };
};

/**
 * Get inventory accounting summary for purchases - shows inventory value acquired, cost basis, and returns
 */
const getInventoryAccountingSummary = async (organizationId, options = {}) => {
    const {
        startDate,
        endDate,
        locationType,
        locationId
    } = options;

    let dateFilter = {};
    if (startDate || endDate) {
        dateFilter.createdAt = {};
        if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
        if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    // Get purchases in the period
    let purchaseQuery = {
        organization: organizationId,
        isDeleted: false,
        ...dateFilter
    };

    if (locationType === 'branch' && locationId) {
        purchaseQuery.branch = locationId;
    } else if (locationType === 'warehouse' && locationId) {
        purchaseQuery.warehouse = locationId;
    }

    const purchases = await Purchase.find(purchaseQuery).lean();

    // Aggregate inventory impact from all purchases
    let totalInventoryCost = 0;
    const productImpact = {};

    for (const purchase of purchases) {
        const stockRecords = await Stock.find({
            purchase: purchase._id,
            organization: organizationId,
            isDeleted: false
        }).lean();

        for (const stock of stockRecords) {
            const stockCost = stock.quantity * (stock.pricePerUnit || stock.price / stock.quantity);
            totalInventoryCost += stockCost;

            // Get product info for categorization
            let productName = 'Unknown';
            if (stock.barcode) {
                const Barcode = require('../models/barcode-model');
                const Variant = require('../models/variant-model');
                const Product = require('../models/product-model');
                
                const barcodeDoc = await Barcode.findById(stock.barcode).lean();
                if (barcodeDoc) {
                    if (barcodeDoc.variant) {
                        const variantDoc = await Variant.findById(barcodeDoc.variant).populate('product').lean();
                        if (variantDoc && variantDoc.product) {
                            productName = variantDoc.product.name;
                        }
                    } else if (barcodeDoc.product) {
                        const productDoc = await Product.findById(barcodeDoc.product).lean();
                        if (productDoc) {
                            productName = productDoc.name;
                        }
                    }
                }
            }

            if (!productImpact[productName]) {
                productImpact[productName] = {
                    quantity: 0,
                    cost: 0
                };
            }
            productImpact[productName].quantity += stock.quantity;
            productImpact[productName].cost += stockCost;
        }
    }

    // Get current inventory value (same as customer accounting)
    let inventoryQuery = {
        organization: organizationId,
        isDeleted: false,
        quantity: { $gt: 0 }
    };

    if (locationType === 'branch' && locationId) {
        inventoryQuery.locationType = 'branch';
        inventoryQuery.location = locationId;
    } else if (locationType === 'warehouse' && locationId) {
        inventoryQuery.locationType = 'warehouse';
        inventoryQuery.location = locationId;
    }

    const currentInventory = await Stock.find(inventoryQuery).lean();
    
    let currentInventoryValue = 0;
    currentInventory.forEach(stock => {
        const value = stock.quantity * (stock.pricePerUnit || stock.price / stock.quantity);
        currentInventoryValue += value;
    });

    // Get total returns value
    const purchaseIds = purchases.map(p => p._id);
    const returns = await PurchaseReturn.find({
        purchase: { $in: purchaseIds },
        organization: organizationId
    }).lean();

    const totalReturnsValue = returns.reduce((sum, r) => sum + (r.returnPrice || 0), 0);

    return {
        period: {
            startDate: startDate || null,
            endDate: endDate || null
        },
        inventoryAcquisition: {
            totalCost: totalInventoryCost,
            totalReturns: totalReturnsValue,
            netInventoryAcquired: totalInventoryCost - totalReturnsValue,
            byProduct: Object.entries(productImpact).map(([product, data]) => ({
                product: product,
                quantity: data.quantity,
                cost: data.cost
            }))
        },
        inventory: {
            currentValue: currentInventoryValue,
            totalQuantity: currentInventory.reduce((sum, s) => sum + s.quantity, 0),
            items: currentInventory.length
        },
        inventoryTurnover: totalInventoryCost > 0 && currentInventoryValue > 0 
            ? totalInventoryCost / currentInventoryValue 
            : 0
    };
};

/**
 * Get accounts payable aging report (standard accounting format)
 */
const getAccountsPayableAging = async (organizationId, options = {}) => {
    const { asOfDate } = options;
    const cutoffDate = asOfDate ? new Date(asOfDate) : new Date();

    // Get all suppliers with outstanding purchases
    const suppliers = await Supplier.find({
        organization: organizationId,
        isDeleted: false
    }).lean();

    const agingReport = [];

    for (const supplier of suppliers) {
        const purchases = await Purchase.find({
            supplier: supplier._id,
            organization: organizationId,
            isDeleted: false,
            remainingAmount: { $gt: 0 } // Only outstanding purchases
        })
        .sort({ createdAt: -1 })
        .lean();

        if (purchases.length === 0) continue;

        let totalOutstanding = 0;
        let current = 0;      // 0-30 days
        let days31_60 = 0;    // 31-60 days
        let days61_90 = 0;    // 61-90 days
        let over90 = 0;       // Over 90 days

        for (const purchase of purchases) {
            const outstanding = purchase.remainingAmount || 0;
            totalOutstanding += outstanding;

            const purchaseDate = purchase.paymentDueDate || purchase.createdAt;
            const daysOld = Math.floor((cutoffDate - new Date(purchaseDate)) / (1000 * 60 * 60 * 24));

            if (daysOld <= 30) {
                current += outstanding;
            } else if (daysOld <= 60) {
                days31_60 += outstanding;
            } else if (daysOld <= 90) {
                days61_90 += outstanding;
            } else {
                over90 += outstanding;
            }
        }

        if (totalOutstanding > 0) {
            agingReport.push({
                supplier: {
                    _id: supplier._id,
                    name: supplier.name,
                    companyName: supplier.companyName,
                    phone: supplier.phone
                },
                totalOutstanding: totalOutstanding,
                current: current,
                days31_60: days31_60,
                days61_90: days61_90,
                over90: over90,
                totalPurchaseRecords: purchases.length
            });
        }
    }

    // Sort by total outstanding descending
    agingReport.sort((a, b) => b.totalOutstanding - a.totalOutstanding);

    const totals = agingReport.reduce((acc, item) => {
        acc.totalOutstanding += item.totalOutstanding;
        acc.current += item.current;
        acc.days31_60 += item.days31_60;
        acc.days61_90 += item.days61_90;
        acc.over90 += item.over90;
        return acc;
    }, {
        totalOutstanding: 0,
        current: 0,
        days31_60: 0,
        days61_90: 0,
        over90: 0
    });

    return {
        asOfDate: cutoffDate,
        agingReport: agingReport,
        totals: totals
    };
};

/**
 * Get double-entry journal entries for a purchase transaction
 * Shows proper accounting entries: DR Inventory/COGS, CR Accounts Payable, DR AP, CR Cash
 */
const getPurchaseJournalEntries = async (purchaseId, organizationId) => {
    const purchase = await Purchase.findOne({
        _id: purchaseId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('supplier', 'name companyName phone')
    .lean();

    if (!purchase) throw new Error('Purchase not found');

    // Get payments for this purchase
    const payments = await InventoryPayment.find({
        purchase: purchaseId,
        organization: organizationId,
        isDeleted: false,
        type: 'payment'
    }).sort({ createdAt: 1 }).lean();

    // Get returns for this purchase
    const returns = await PurchaseReturn.find({
        purchase: purchaseId,
        organization: organizationId
    }).lean();

    // Get applied credits for this purchase
    const credits = await AppliedCredit.find({
        $or: [
            { purchase: purchaseId },
            { appliedToPurchase: purchaseId }
        ],
        organization: organizationId,
        isDeleted: false
    }).lean();

    const journalEntries = [];

    // ENTRY 1: Purchase transaction
    // DR Inventory (or COGS if expensed immediately)
    // CR Accounts Payable
    const purchaseAmount = purchase.totalAmount || 0;
    const paidAtPurchase = purchase.paidAmount || 0;

    // Calculate actual inventory cost from stock records
    const stockRecords = await Stock.find({
        purchase: purchaseId,
        organization: organizationId,
        isDeleted: false
    }).lean();

    let totalInventoryCost = 0;
    const inventoryItems = [];

    for (const stock of stockRecords) {
        const costPerUnit = stock.pricePerUnit || (stock.price / stock.quantity);
        const stockCost = costPerUnit * stock.quantity;
        totalInventoryCost += stockCost;

        // Get product info
        let productName = 'Unknown Product';
        if (stock.barcode) {
            const Barcode = require('../models/barcode-model');
            const Variant = require('../models/variant-model');
            const Product = require('../models/product-model');
            
            const barcodeDoc = await Barcode.findById(stock.barcode).lean();
            if (barcodeDoc) {
                if (barcodeDoc.variant) {
                    const variantDoc = await Variant.findById(barcodeDoc.variant).populate('product').lean();
                    if (variantDoc && variantDoc.product) {
                        productName = variantDoc.product.name;
                    }
                } else if (barcodeDoc.product) {
                    const productDoc = await Product.findById(barcodeDoc.product).lean();
                    if (productDoc) {
                        productName = productDoc.name;
                    }
                }
            }
        }

        inventoryItems.push({
            stockId: stock._id,
            quantity: stock.quantity,
            cost: stockCost,
            costPerUnit: costPerUnit,
            productName: productName
        });
    }

    if (paidAtPurchase > 0) {
        // Partially paid at purchase time
        journalEntries.push({
            date: purchase.createdAt,
            entryNumber: 1,
            description: `Purchase ${purchase.referenceNumber} - Partial payment at purchase`,
            entries: [
                {
                    account: 'Cash',
                    type: 'credit',
                    amount: paidAtPurchase,
                    description: 'Cash paid at purchase'
                },
                {
                    account: 'Inventory',
                    type: 'debit',
                    amount: totalInventoryCost || purchaseAmount,
                    description: 'Inventory acquired (cost basis)'
                },
                {
                    account: 'Accounts Payable',
                    type: 'credit',
                    amount: purchaseAmount - paidAtPurchase,
                    description: 'Amount owed to supplier'
                }
            ]
        });
    } else {
        // Fully on credit
        journalEntries.push({
            date: purchase.createdAt,
            entryNumber: 1,
            description: `Purchase ${purchase.referenceNumber} - Credit purchase`,
            entries: [
                {
                    account: 'Inventory',
                    type: 'debit',
                    amount: totalInventoryCost || purchaseAmount,
                    description: 'Inventory acquired (cost basis)'
                },
                {
                    account: 'Accounts Payable',
                    type: 'credit',
                    amount: purchaseAmount,
                    description: 'We owe supplier'
                }
            ],
            inventoryDetails: inventoryItems
        });
    }

    // ENTRY 2: Returns (if any)
    if (returns.length > 0) {
        const totalReturnValue = returns.reduce((sum, r) => sum + (r.returnPrice || 0), 0);
        
        returns.forEach((ret, index) => {
            journalEntries.push({
                date: ret.returnDate || ret.createdAt,
                entryNumber: 2 + index,
                description: `Return for Purchase ${purchase.referenceNumber}`,
                entries: [
                    {
                        account: 'Accounts Payable',
                        type: 'debit',
                        amount: ret.returnPrice,
                        description: 'Reducing amount owed to supplier'
                    },
                    {
                        account: 'Inventory',
                        type: 'credit',
                        amount: ret.returnPrice,
                        description: 'Inventory returned (at cost)'
                    }
                ]
            });
        });

        // If return value exceeds what we owe, create credit
        const netAfterReturns = purchaseAmount - totalReturnValue;
        if (netAfterReturns < 0) {
            // Supplier owes us (credit balance)
            journalEntries.push({
                date: returns[returns.length - 1].returnDate || returns[returns.length - 1].createdAt,
                entryNumber: 2 + returns.length,
                description: `Credit from returns for Purchase ${purchase.referenceNumber}`,
                entries: [
                    {
                        account: 'Accounts Payable',
                        type: 'debit',
                        amount: Math.abs(netAfterReturns),
                        description: 'Clearing payable'
                    },
                    {
                        account: 'Supplier Credit Balance',
                        type: 'debit',
                        amount: Math.abs(netAfterReturns),
                        description: 'Supplier owes us (asset)'
                    }
                ]
            });
        }
    }

    // ENTRY 3+: Subsequent payments (if any)
    if (payments.length > 0 && paidAtPurchase < purchaseAmount) {
        payments.forEach((payment, index) => {
            // Only add entries for payments after initial purchase
            if (new Date(payment.createdAt) > new Date(purchase.createdAt)) {
                journalEntries.push({
                    date: payment.createdAt,
                    entryNumber: 3 + (returns.length > 0 ? returns.length : 0) + index,
                    description: `Payment made for purchase ${purchase.referenceNumber}`,
                    entries: [
                        {
                            account: 'Accounts Payable',
                            type: 'debit',
                            amount: payment.paidAmount,
                            description: 'Reducing amount owed'
                        },
                        {
                            account: 'Cash',
                            type: 'credit',
                            amount: payment.paidAmount,
                            description: `Payment via ${payment.paymentMethod}`
                        }
                    ]
                });
            }
        });
    }

    // Calculate final balances
    const totalPaid = payments.reduce((sum, p) => sum + p.paidAmount, 0) + paidAtPurchase;
    const totalReturnsValue = returns.reduce((sum, r) => sum + (r.returnPrice || 0), 0);
    const netPurchaseAmount = purchaseAmount - totalReturnsValue;
    const outstandingAP = Math.max(0, netPurchaseAmount - totalPaid);

    return {
        purchase: {
            _id: purchase._id,
            referenceNumber: purchase.referenceNumber,
            date: purchase.createdAt,
            supplier: {
                _id: purchase.supplier._id,
                name: purchase.supplier.name,
                companyName: purchase.supplier.companyName,
                phone: purchase.supplier.phone
            }
        },
        journalEntries: journalEntries,
        summary: {
            purchaseAmount: purchaseAmount,
            inventoryCost: totalInventoryCost || purchaseAmount,
            returns: totalReturnsValue,
            netPurchaseAmount: netPurchaseAmount,
            totalPaid: totalPaid,
            outstandingAccountsPayable: outstandingAP
        },
        accountingEquation: {
            assets: {
                cash: -totalPaid, // Reduced (negative value)
                inventory: totalInventoryCost || purchaseAmount,
                supplierCreditBalance: netPurchaseAmount < 0 ? Math.abs(netPurchaseAmount) : 0
            },
            liabilities: {
                accountsPayable: outstandingAP
            },
            expenses: {
                // Purchase cost (already in inventory if not sold)
            }
        }
    };
};

const SupplierAccountingServices = {
    getSupplierAccountingLedger,
    getAllSuppliersAccountingLedger,
    getPurchasesAccountingData,
    getInventoryAccountingSummary,
    getAccountsPayableAging,
    getPurchaseJournalEntries
};

module.exports = SupplierAccountingServices;

