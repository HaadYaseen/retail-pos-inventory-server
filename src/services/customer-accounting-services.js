const Customer = require('../models/customer-model');
const Sale = require('../models/new-sales-model');
const CustomerCredit = require('../models/customer-credit-model');
const CustomerDebt = require('../models/customer-debt-model');
const CustomerPayment = require('../models/customer-payment-model');
const Stock = require('../models/stock-model');
const Variant = require('../models/variant-model');
const Product = require('../models/product-model');

/**
 * Get accounting-standard customer ledger with proper sign conventions
 * Accounts Receivable: Positive = Customer owes us (standard accounting)
 * Customer Credit Balance: Positive = We owe customer (standard accounting)
 */
const getCustomerAccountingLedger = async (customerId, organizationId) => {
    const customer = await Customer.findById(customerId);
    if (!customer) throw new Error('Customer not found');

    // Get all parent sales and their latest child versions
    const parentSales = await Sale.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false,
        isParentSale: true
    }).populate('branch warehouse salesman').sort({ createdAt: -1 });

    const currentSales = [];
    for (const parentSale of parentSales) {
        const latestChildSale = await Sale.findOne({
            parentSale: parentSale._id,
            organization: organizationId,
            isDeleted: false
        })
        .populate('branch warehouse salesman')
        .sort({ createdAt: -1 })
        .lean();

        const currentSale = latestChildSale || parentSale;
        currentSales.push(currentSale);
    }
    currentSales.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // Get credits and debts
    const customerCredits = await CustomerCredit.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('sourceSale', 'customSaleId grandTotal createdAt')
    .populate('appliedToSale', 'customSaleId grandTotal createdAt')
    .populate('addedBy', 'name')
    .sort({ createdAt: -1 });

    const customerDebts = await CustomerDebt.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('sourceSale', 'customSaleId grandTotal createdAt')
    .populate('sourcePayment', 'paidAmount paymentMethod createdAt')
    .populate('addedBy', 'name')
    .sort({ createdAt: -1 });

    const customerPayments = await CustomerPayment.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('sale')
    .sort({ createdAt: -1 });

    // Calculate in accounting-standard format
    const accountsReceivable = customerDebts.reduce((sum, debt) => sum + debt.getTotalDebt(), 0);
    const customerCreditBalance = customerCredits
        .filter(credit => credit.status === 'available' || credit.status === 'partiallyApplied')
        .reduce((sum, credit) => sum + credit.remainingCredit, 0);

    // Net Receivable = AR - Credit Balance (standard accounting: positive = they owe us)
    const netReceivable = accountsReceivable - customerCreditBalance;

    // Total sales revenue
    const totalSalesRevenue = currentSales.reduce((sum, s) => sum + (s.grandTotal || 0), 0);

    // Total payments received
    const totalPaymentsReceived = customerPayments.reduce((sum, cp) => sum + cp.paidAmount, 0);

    return {
        customer: {
            _id: customer._id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email
        },
        accountingSummary: {
            // Accounts Receivable (Asset) - Positive means customer owes us
            accountsReceivable: accountsReceivable,
            // Customer Credit Balance (Liability) - Positive means we owe customer
            customerCreditBalance: customerCreditBalance,
            // Net Receivable Position - Positive = they owe us, Negative = we owe them
            netReceivable: netReceivable,
            // Total Sales Revenue (Income)
            totalSalesRevenue: totalSalesRevenue,
            // Total Payments Received (Cash/AR reduction)
            totalPaymentsReceived: totalPaymentsReceived,
            // Outstanding Amount (same as AR for clarity)
            outstandingAmount: accountsReceivable
        },
        transactions: {
            sales: currentSales.map(s => ({
                _id: s._id,
                customSaleId: s.customSaleId,
                date: s.createdAt,
                revenue: s.grandTotal || 0,
                paid: s.totalPaidAmount || 0,
                outstanding: Math.max(0, (s.grandTotal || 0) - (s.totalPaidAmount || 0)),
                paymentStatus: s.paymentStatus,
                location: s.branch || s.warehouse,
                locationType: s.branch ? 'branch' : 'warehouse',
                salesman: s.salesman
            })),
            payments: customerPayments.map(cp => ({
                _id: cp._id,
                date: cp.createdAt,
                amount: cp.paidAmount,
                paymentMethod: cp.paymentMethod,
                saleId: cp.sale?.customSaleId || 'N/A'
            })),
            credits: customerCredits.map(credit => ({
                _id: credit._id,
                date: credit.createdAt,
                creditAmount: credit.creditAmount,
                remainingCredit: credit.remainingCredit,
                appliedAmount: credit.appliedAmount,
                status: credit.status,
                sourceSaleId: credit.sourceSale?.customSaleId || 'N/A'
            })),
            debts: customerDebts.map(debt => ({
                _id: debt._id,
                date: debt.createdAt,
                debtAmount: debt.debtAmount,
                remainingDebt: debt.remainingDebt,
                paidAmount: debt.paidAmount,
                status: debt.status,
                sourceSaleId: debt.sourceSale?.customSaleId || 'N/A'
            }))
        }
    };
};

/**
 * Get all customers with accounting-standard ledger summaries
 */
const getAllCustomersAccountingLedger = async (organizationId, options = {}) => {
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
            { phone: { $regex: search, $options: 'i' } }
        ];
    }

    if (status !== 'all') {
        query.isActive = status === 'active';
    }

    const customers = await Customer.find(query)
        .sort({ updatedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit);

    const totalCustomers = await Customer.countDocuments(query);

    const customersWithLedgers = await Promise.all(
        customers.map(async (customer) => {
            try {
                const ledger = await getCustomerAccountingLedger(customer._id, organizationId);
                return {
                    customer: {
                        _id: customer._id,
                        name: customer.name,
                        phone: customer.phone,
                        isActive: customer.isActive,
                        isFavCustomer: customer.isFavCustomer
                    },
                    accountingSummary: ledger.accountingSummary,
                    error: null
                };
            } catch (error) {
                return {
                    customer: {
                        _id: customer._id,
                        name: customer.name,
                        phone: customer.phone,
                        isActive: customer.isActive,
                        isFavCustomer: customer.isFavCustomer
                    },
                    accountingSummary: null,
                    error: error.message
                };
            }
        })
    );

    return {
        customers: customersWithLedgers,
        pagination: {
            total: totalCustomers,
            page,
            limit,
            totalPages: Math.ceil(totalCustomers / limit)
        }
    };
};

/**
 * Get sales accounting data with COGS (Cost of Goods Sold) and inventory impact
 */
const getSalesAccountingData = async (organizationId, options = {}) => {
    const {
        startDate,
        endDate,
        customerId,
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
        isParentSale: true, // Only get parent sales
        ...dateFilter
    };

    if (customerId) {
        query.customer = customerId;
    }

    const ps = paymentStatus != null && String(paymentStatus).trim() !== '' ? String(paymentStatus).trim() : 'all';
    if (ps.toLowerCase() !== 'all') {
        query.paymentStatus = ps;
    }

    // Get parent sales
    const parentSales = await Sale.find(query)
        .populate('customer', 'name phone')
        .populate('branch warehouse salesman')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

    const totalSales = await Sale.countDocuments(query);

    // For each parent sale, get latest child or use parent
    const salesWithAccounting = await Promise.all(
        parentSales.map(async (parentSale) => {
            const latestChildSale = await Sale.findOne({
                parentSale: parentSale._id,
                organization: organizationId,
                isDeleted: false
            })
            .populate('branch warehouse salesman')
            .sort({ createdAt: -1 })
            .lean();

            const currentSale = latestChildSale || parentSale.toObject();

            // Calculate COGS from inventory impact
            let totalCostOfGoodsSold = 0;
            const inventoryImpact = [];

            if (currentSale.saleLines && currentSale.saleLines.length > 0) {
                for (const saleLine of currentSale.saleLines) {
                    let lineCost = 0;
                    const lineImpact = [];

                    // Get stock records that were used in this sale
                    if (saleLine.stock && saleLine.stock.length > 0) {
                        for (const stockRef of saleLine.stock) {
                            const stockDoc = await Stock.findById(stockRef.stockId).lean();
                            if (stockDoc) {
                                const stockCost = (stockDoc.pricePerUnit || stockDoc.price / stockDoc.quantity) * stockRef.quantity;
                                totalCostOfGoodsSold += stockCost;
                                lineCost += stockCost;

                                // Get variant/product info
                                let variantInfo = null;
                                if (stockDoc.barcode) {
                                    const Variant = require('../models/variant-model');
                                    const Product = require('../models/product-model');
                                    const Barcode = require('../models/barcode-model');
                                    
                                    const barcodeDoc = await Barcode.findById(stockDoc.barcode).lean();
                                    if (barcodeDoc) {
                                        if (barcodeDoc.variant) {
                                            const variantDoc = await Variant.findById(barcodeDoc.variant).populate('product').lean();
                                            if (variantDoc) {
                                                variantInfo = {
                                                    name: variantDoc.product?.name || 'Unknown',
                                                    variant: variantDoc.size || variantDoc.colour || 'Standard'
                                                };
                                            }
                                        } else if (barcodeDoc.product) {
                                            const productDoc = await Product.findById(barcodeDoc.product).lean();
                                            if (productDoc) {
                                                variantInfo = {
                                                    name: productDoc.name,
                                                    variant: 'Standalone'
                                                };
                                            }
                                        }
                                    }
                                }

                                lineImpact.push({
                                    stockId: stockRef.stockId,
                                    quantity: stockRef.quantity,
                                    cost: stockCost,
                                    costPerUnit: stockDoc.pricePerUnit || (stockDoc.price / stockDoc.quantity),
                                    variantInfo: variantInfo
                                });
                            }
                        }
                    }

                    inventoryImpact.push({
                        saleLineId: saleLine.variant,
                        quantity: saleLine.quantity,
                        sellingPrice: saleLine.price,
                        revenue: saleLine.total,
                        costOfGoodsSold: lineCost,
                        inventoryItems: lineImpact
                    });
                }
            }

            // Calculate gross profit
            const revenue = currentSale.grandTotal || 0;
            const grossProfit = revenue - totalCostOfGoodsSold;
            const grossProfitMargin = revenue > 0 ? (grossProfit / revenue) * 100 : 0;

            return {
                _id: currentSale._id,
                customSaleId: currentSale.customSaleId,
                date: currentSale.createdAt,
                customer: {
                    _id: parentSale.customer._id,
                    name: parentSale.customer.name,
                    phone: parentSale.customer.phone
                },
                revenue: revenue,
                costOfGoodsSold: totalCostOfGoodsSold,
                grossProfit: grossProfit,
                grossProfitMargin: grossProfitMargin,
                totalPaid: currentSale.totalPaidAmount || 0,
                outstanding: Math.max(0, revenue - (currentSale.totalPaidAmount || 0)),
                paymentStatus: currentSale.paymentStatus,
                location: currentSale.branch || currentSale.warehouse,
                locationType: currentSale.branch ? 'branch' : 'warehouse',
                salesman: currentSale.salesman,
                inventoryImpact: inventoryImpact
            };
        })
    );

    // Calculate aggregate totals
    const totals = salesWithAccounting.reduce((acc, sale) => {
        acc.totalRevenue += sale.revenue;
        acc.totalCOGS += sale.costOfGoodsSold;
        acc.totalGrossProfit += sale.grossProfit;
        acc.totalPaid += sale.totalPaid;
        acc.totalOutstanding += sale.outstanding;
        return acc;
    }, {
        totalRevenue: 0,
        totalCOGS: 0,
        totalGrossProfit: 0,
        totalPaid: 0,
        totalOutstanding: 0
    });

    totals.overallGrossProfitMargin = totals.totalRevenue > 0 
        ? (totals.totalGrossProfit / totals.totalRevenue) * 100 
        : 0;

    return {
        sales: salesWithAccounting,
        totals: totals,
        pagination: {
            total: totalSales,
            page,
            limit,
            totalPages: Math.ceil(totalSales / limit)
        }
    };
};

/**
 * Get inventory accounting summary - shows inventory value, COGS, and turnover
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

    // Get all sales in the period
    let saleQuery = {
        organization: organizationId,
        isDeleted: false,
        isParentSale: true,
        ...dateFilter
    };

    if (locationType === 'branch' && locationId) {
        saleQuery.branch = locationId;
    } else if (locationType === 'warehouse' && locationId) {
        saleQuery.warehouse = locationId;
    }

    const sales = await Sale.find(saleQuery).lean();

    // Aggregate inventory impact from all sales
    let totalCOGS = 0;
    const productImpact = {};

    for (const sale of sales) {
        if (sale.saleLines && sale.saleLines.length > 0) {
            for (const saleLine of sale.saleLines) {
                if (saleLine.stock && saleLine.stock.length > 0) {
                    for (const stockRef of saleLine.stock) {
                        const stockDoc = await Stock.findById(stockRef.stockId).lean();
                        if (stockDoc) {
                            const stockCost = (stockDoc.pricePerUnit || stockDoc.price / stockDoc.quantity) * stockRef.quantity;
                            totalCOGS += stockCost;

                            // Get product info for categorization
                            let productName = 'Unknown';
                            if (stockDoc.barcode) {
                                const Barcode = require('../models/barcode-model');
                                const Variant = require('../models/variant-model');
                                const Product = require('../models/product-model');
                                
                                const barcodeDoc = await Barcode.findById(stockDoc.barcode).lean();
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
                            productImpact[productName].quantity += stockRef.quantity;
                            productImpact[productName].cost += stockCost;
                        }
                    }
                }
            }
        }
    }

    // Get current inventory value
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

    return {
        period: {
            startDate: startDate || null,
            endDate: endDate || null
        },
        costOfGoodsSold: {
            total: totalCOGS,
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
        inventoryTurnover: totalCOGS > 0 && currentInventoryValue > 0 
            ? totalCOGS / currentInventoryValue 
            : 0
    };
};

/**
 * Get accounts receivable aging report (standard accounting format)
 */
const getAccountsReceivableAging = async (organizationId, options = {}) => {
    const { asOfDate } = options;
    const cutoffDate = asOfDate ? new Date(asOfDate) : new Date();

    // Get all customers with outstanding debts
    const customers = await Customer.find({
        organization: organizationId,
        isDeleted: false
    }).lean();

    const agingReport = [];

    for (const customer of customers) {
        const debts = await CustomerDebt.find({
            customer: customer._id,
            organization: organizationId,
            isDeleted: false,
            status: { $in: ['outstanding', 'partiallyPaid'] }
        })
        .populate('sourceSale', 'createdAt customSaleId')
        .sort({ createdAt: -1 })
        .lean();

        if (debts.length === 0) continue;

        let totalOutstanding = 0;
        let current = 0;      // 0-30 days
        let days31_60 = 0;    // 31-60 days
        let days61_90 = 0;    // 61-90 days
        let over90 = 0;       // Over 90 days

        for (const debt of debts) {
            const outstanding = debt.remainingDebt || debt.debtAmount;
            totalOutstanding += outstanding;

            const debtDate = debt.sourceSale?.createdAt || debt.createdAt;
            const daysOld = Math.floor((cutoffDate - new Date(debtDate)) / (1000 * 60 * 60 * 24));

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
                customer: {
                    _id: customer._id,
                    name: customer.name,
                    phone: customer.phone
                },
                totalOutstanding: totalOutstanding,
                current: current,
                days31_60: days31_60,
                days61_90: days61_90,
                over90: over90,
                totalDebtRecords: debts.length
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
 * Get double-entry journal entries for a sale transaction
 * Shows proper accounting entries: DR Accounts Receivable, CR Revenue, DR COGS, CR Inventory
 */
const getSaleJournalEntries = async (saleId, organizationId) => {
    const sale = await Sale.findOne({
        _id: saleId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('customer', 'name phone')
    .lean();

    if (!sale) throw new Error('Sale not found');

    // Get latest child sale if exists
    const latestChildSale = await Sale.findOne({
        parentSale: saleId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('customer', 'name phone')
    .sort({ createdAt: -1 })
    .lean();

    const currentSale = latestChildSale || sale;

    // Get payment records
    const payments = await CustomerPayment.find({
        sale: currentSale._id,
        organization: organizationId,
        isDeleted: false
    }).sort({ createdAt: 1 }).lean();

    const journalEntries = [];

    // ENTRY 1: Sale transaction
    // DR Accounts Receivable (or Cash if paid immediately)
    // CR Sales Revenue
    const revenue = currentSale.grandTotal || 0;
    const paidAtSale = currentSale.totalPaidAmount || 0;

    if (paidAtSale > 0) {
        // Partially paid at sale time
        journalEntries.push({
            date: currentSale.createdAt,
            entryNumber: 1,
            description: `Sale ${currentSale.customSaleId} - Partial payment at sale`,
            entries: [
                {
                    account: 'Cash',
                    type: 'debit',
                    amount: paidAtSale,
                    description: 'Cash received at sale'
                },
                {
                    account: 'Accounts Receivable',
                    type: 'debit',
                    amount: revenue - paidAtSale,
                    description: 'Amount owed by customer'
                },
                {
                    account: 'Sales Revenue',
                    type: 'credit',
                    amount: revenue,
                    description: `Revenue from sale ${currentSale.customSaleId}`
                }
            ]
        });
    } else {
        // Fully on credit
        journalEntries.push({
            date: currentSale.createdAt,
            entryNumber: 1,
            description: `Sale ${currentSale.customSaleId} - Credit sale`,
            entries: [
                {
                    account: 'Accounts Receivable',
                    type: 'debit',
                    amount: revenue,
                    description: 'Customer owes us'
                },
                {
                    account: 'Sales Revenue',
                    type: 'credit',
                    amount: revenue,
                    description: `Revenue from sale ${currentSale.customSaleId}`
                }
            ]
        });
    }

    // ENTRY 2: Cost of Goods Sold
    // DR Cost of Goods Sold
    // CR Inventory
    let totalCOGS = 0;
    const inventoryReductions = [];

    if (currentSale.saleLines && currentSale.saleLines.length > 0) {
        for (const saleLine of currentSale.saleLines) {
            if (saleLine.stock && saleLine.stock.length > 0) {
                for (const stockRef of saleLine.stock) {
                    const stockDoc = await Stock.findById(stockRef.stockId).lean();
                    if (stockDoc) {
                        const costPerUnit = stockDoc.pricePerUnit || (stockDoc.price / stockDoc.quantity);
                        const lineCOGS = costPerUnit * stockRef.quantity;
                        totalCOGS += lineCOGS;

                        // Get product info
                        let productName = 'Unknown Product';
                        if (stockDoc.barcode) {
                            const Barcode = require('../models/barcode-model');
                            const Variant = require('../models/variant-model');
                            const Product = require('../models/product-model');
                            
                            const barcodeDoc = await Barcode.findById(stockDoc.barcode).lean();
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

                        inventoryReductions.push({
                            product: productName,
                            quantity: stockRef.quantity,
                            cost: lineCOGS,
                            costPerUnit: costPerUnit
                        });
                    }
                }
            }
        }
    }

    if (totalCOGS > 0) {
        journalEntries.push({
            date: currentSale.createdAt,
            entryNumber: 2,
            description: `Sale ${currentSale.customSaleId} - Cost of Goods Sold`,
            entries: [
                {
                    account: 'Cost of Goods Sold',
                    type: 'debit',
                    amount: totalCOGS,
                    description: 'Cost of inventory sold'
                },
                {
                    account: 'Inventory',
                    type: 'credit',
                    amount: totalCOGS,
                    description: 'Inventory reduced by cost amount'
                }
            ],
            inventoryDetails: inventoryReductions
        });
    }

    // ENTRY 3+: Subsequent payments (if any)
    if (payments.length > 0 && paidAtSale < revenue) {
        payments.forEach((payment, index) => {
            // Only add entries for payments after initial sale
            if (new Date(payment.createdAt) > new Date(currentSale.createdAt)) {
                journalEntries.push({
                    date: payment.createdAt,
                    entryNumber: 3 + index,
                    description: `Payment received for sale ${currentSale.customSaleId}`,
                    entries: [
                        {
                            account: 'Cash',
                            type: 'debit',
                            amount: payment.paidAmount,
                            description: `Payment via ${payment.paymentMethod}`
                        },
                        {
                            account: 'Accounts Receivable',
                            type: 'credit',
                            amount: payment.paidAmount,
                            description: 'Reducing customer receivable'
                        }
                    ]
                });
            }
        });
    }

    // Calculate final balances
    const totalPaid = payments.reduce((sum, p) => sum + p.paidAmount, 0);
    const outstandingAR = revenue - totalPaid;

    return {
        sale: {
            _id: currentSale._id,
            customSaleId: currentSale.customSaleId,
            date: currentSale.createdAt,
            customer: {
                _id: currentSale.customer._id,
                name: currentSale.customer.name,
                phone: currentSale.customer.phone
            }
        },
        journalEntries: journalEntries,
        summary: {
            revenue: revenue,
            costOfGoodsSold: totalCOGS,
            grossProfit: revenue - totalCOGS,
            grossProfitMargin: revenue > 0 ? ((revenue - totalCOGS) / revenue) * 100 : 0,
            totalPaid: totalPaid,
            outstandingAccountsReceivable: outstandingAR
        },
        accountingEquation: {
            assets: {
                cash: totalPaid,
                accountsReceivable: outstandingAR,
                inventory: -totalCOGS // Reduced
            },
            revenue: revenue,
            expenses: {
                costOfGoodsSold: totalCOGS
            },
            netIncome: revenue - totalCOGS
        }
    };
};

const CustomerAccountingServices = {
    getCustomerAccountingLedger,
    getAllCustomersAccountingLedger,
    getSalesAccountingData,
    getInventoryAccountingSummary,
    getAccountsReceivableAging,
    getSaleJournalEntries
};

module.exports = CustomerAccountingServices;

