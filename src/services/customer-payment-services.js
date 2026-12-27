const CustomerPayment = require('../models/customer-payment-model');
const CustomerCredit = require('../models/customer-credit-model');
const CustomerDebt = require('../models/customer-debt-model');
const Sale = require('../models/new-sales-model');
const Customer = require('../models/customer-model');
const { OpeningBalanceSettlement, OPENING_SETTLEMENT_FLOW } = require('../models/opening-balance-settlement-model');

const createCustomerPayment = async (postData) => await CustomerPayment.create(postData);

const getCustomerPaymentById = async (id, includePassword = false) => {
    return await CustomerPayment.findOne({ _id: id })
        .populate('customer')
        .populate('sale')
        .populate('addedBy')
        .populate('organization')
        .lean();
};

const getAllCustomerPayments = async (filter) => await CustomerPayment.find(filter, { password: 0 })
    .populate('customer')
    .populate('sale')
    .populate('addedBy')
    .populate('organization')
    .sort({ createdAt: -1 })
    .lean();

const getNumberOfCustomerPayments = async (filter = {}) => await CustomerPayment.countDocuments(filter);

const getCustomerPayment = async (filter, includePassword = false) => {
    const projection = includePassword ? {} : { password: 0 };
    return await CustomerPayment.findOne({ ...filter }, projection)
        .populate('customer')
        .populate('sale')
        .populate('addedBy')
        .populate('organization')
        .lean();
};

const updateCustomerPaymentById = (id, updateData) =>
    CustomerPayment.findByIdAndUpdate(id, { $set: updateData }, { new: true, runValidators: true })
        .populate('customer')
        .populate('sale')
        .populate('addedBy')
        .populate('organization')
        .lean();

const deleteCustomerPaymentById = async (id) => await CustomerPayment.findByIdAndDelete(id);

const dropCustomerPaymentCollection = async () => {
    await CustomerPayment.db.syncIndexes();
    await CustomerPayment.collection.drop();
};

const getCustomerPaymentsByCustomer = async (customerId, organizationId) => {
    return await CustomerPayment.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false
    })
        .populate('customer')
        .populate('sale')
        .populate('addedBy')
        .populate('organization')
        .sort({ createdAt: -1 })
        .lean();
};

const { findCustomerPaymentPopulatedLeanForSaleChain } = require('../utils/customer-payment-sale-chain');

const getCustomerPaymentBySale = async (saleId, organizationId) => {
    return findCustomerPaymentPopulatedLeanForSaleChain(saleId, organizationId);
};

const getCustomerPaymentSummary = async (customerId, organizationId) => {
    const customer = await Customer.findById(customerId);
    if (!customer) throw new Error('Customer not found');

    // Get all parent sales first
    const parentSales = await Sale.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false,
        isParentSale: true
    }).populate('branch warehouse salesman').sort({ createdAt: -1 }); // Sort by latest first

    // For each parent sale, find the latest child sale (or use parent if no child exists)
    const currentSales = [];
    
    for (const parentSale of parentSales) {
        // Find the most recent child sale for this parent
        const latestChildSale = await Sale.findOne({
            parentSale: parentSale._id,
        organization: organizationId,
        isDeleted: false
        })
        .populate('branch warehouse salesman')
        .sort({ createdAt: -1 })
        .lean();

        // Use the latest child sale if it exists, otherwise use the parent sale
        // This ensures we only count the CURRENT state of each sale
        const currentSale = latestChildSale || parentSale;
        currentSales.push(currentSale);
    }

    // Sort currentSales by latest first
    currentSales.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const customerPayments = await CustomerPayment.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false
    }).populate('sale').sort({ createdAt: -1 }); // Sort by latest first

    // Fetch sale update logs for returns data
    const SaleUpdateLog = require('../models/sale-update-log-model');
    const saleUpdateLogs = await SaleUpdateLog.find({
        organization: organizationId,
        isDeleted: false,
        'changes.saleLines.action': 'removed' // Only get logs where items were removed (returned)
    })
    .populate('sale parentSale childSale updatedBy')
    .populate({
        path: 'sale',
        match: { customer: customerId } // Only logs for this customer
    })
    .sort({ createdAt: -1 });

    // Filter out logs where sale is null (customer doesn't match)
    const customerSaleUpdateLogs = saleUpdateLogs.filter(log => log.sale !== null);
    
    // Sort returns by latest first
    customerSaleUpdateLogs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // Calculate totals from CURRENT sales only (latest state of each sale)
    const totalSales = currentSales.reduce((sum, s) => sum + (s.grandTotal || 0), 0);
    
    // Calculate total paid from CustomerPayment records (actual cash payments only)
    const totalPaid = customerPayments.reduce((sum, cp) => sum + cp.paidAmount, 0);
    
    const totalRemaining = currentSales.reduce((sum, s) => sum + Math.max(0, (s.grandTotal || 0) - (s.totalPaidAmount || 0)), 0);
    
    // Get detailed credit records
    const customerCredits = await CustomerCredit.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('sourceSale', 'customSaleId grandTotal createdAt')
    .populate('appliedToSale', 'customSaleId grandTotal createdAt')
    .populate('addedBy', 'name')
    .sort({ createdAt: -1 }); // Sort by latest first
    
    // Get detailed debt records
    const customerDebts = await CustomerDebt.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('sourceSale', 'customSaleId grandTotal createdAt')
    .populate('sourcePayment', 'paidAmount paymentMethod createdAt')
    .populate('addedBy', 'name')
    .sort({ createdAt: -1 }); // Sort by latest first
    
    // Calculate credit totals from detailed records
    const totalAvailableCredits = customerCredits
        .filter(credit => credit.status === 'available' || credit.status === 'partiallyApplied')
        .reduce((sum, credit) => sum + credit.remainingCredit, 0);
    
    const totalAppliedCredits = customerCredits
        .filter(credit => credit.status === 'applied' || credit.status === 'partiallyApplied')
        .reduce((sum, credit) => sum + credit.appliedAmount, 0);
    
    const totalPartiallyAppliedCredits = customerCredits
        .filter(credit => credit.status === 'partiallyApplied')
        .reduce((sum, credit) => sum + credit.appliedAmount, 0);
    
    // Calculate debt totals from detailed records
    const totalDebts = customerDebts.reduce((sum, debt) => sum + debt.debtAmount, 0);
    const totalPaidDebts = customerDebts.reduce((sum, debt) => sum + debt.paidAmount, 0);
    const totalOutstandingDebts = customerDebts.reduce((sum, debt) => sum + debt.getTotalDebt(), 0);
    
    // Calculate total returns from sale update logs
    const totalReturns = customerSaleUpdateLogs.reduce((sum, log) => {
        return sum + (log.changes?.totals?.grandTotalDifference || 0);
    }, 0);

    // CREDIT ISOLATION LOGIC: Separate credits and debts by creation date
    // Credits created after the latest debt should not be applied to historical debts
    const latestDebtDate = customerDebts.length > 0 
        ? Math.max(...customerDebts.map(debt => new Date(debt.createdAt).getTime()))
        : 0;
    
    // Separate credits into "historical" and "future" based on debt creation
    const historicalCredits = customerCredits.filter(credit => 
        new Date(credit.createdAt).getTime() <= latestDebtDate
    );
    const futureCredits = customerCredits.filter(credit => 
        new Date(credit.createdAt).getTime() > latestDebtDate
    );
    
    // Calculate isolated credit amounts
    const totalHistoricalCredits = historicalCredits
        .filter(credit => credit.status === 'available' || credit.status === 'partiallyApplied')
        .reduce((sum, credit) => sum + credit.remainingCredit, 0);
    
    const totalFutureCredits = futureCredits
        .filter(credit => credit.status === 'available' || credit.status === 'partiallyApplied')
        .reduce((sum, credit) => sum + credit.remainingCredit, 0);
    
    // Map credits for frontend display with isolation information
    const appliedCredits = customerCredits.map(credit => {
        const isHistorical = new Date(credit.createdAt).getTime() <= latestDebtDate;
        return {
            _id: credit._id,
            creditAmount: credit.creditAmount,
            remainingCredit: credit.remainingCredit,
            appliedAmount: credit.appliedAmount,
            status: credit.status,
            notes: credit.notes,
            isHistorical: isHistorical,
            canApplyToHistoricalDebts: !isHistorical, // Only future credits can apply to historical debts
            sourceSale: {
                _id: credit.sourceSale._id,
                customSaleId: credit.sourceSale.customSaleId,
                grandTotal: credit.sourceSale.grandTotal,
                createdAt: credit.sourceSale.createdAt
            },
            appliedToSale: credit.appliedToSale ? {
                _id: credit.appliedToSale._id,
                customSaleId: credit.appliedToSale.customSaleId,
                grandTotal: credit.appliedToSale.grandTotal,
                createdAt: credit.appliedToSale.createdAt
            } : null,
            addedBy: credit.addedBy?.name || 'Unknown',
            createdAt: credit.createdAt
        };
    });
    
    // Map debts for frontend display
    const debts = customerDebts.map(debt => ({
        _id: debt._id,
        debtAmount: debt.debtAmount,
        remainingDebt: debt.remainingDebt,
        paidAmount: debt.paidAmount,
        status: debt.status,
        dueDate: debt.dueDate,
        notes: debt.notes,
        sourceSale: {
            _id: debt.sourceSale._id,
            customSaleId: debt.sourceSale.customSaleId,
            grandTotal: debt.sourceSale.grandTotal,
            createdAt: debt.sourceSale.createdAt
        },
        sourcePayment: debt.sourcePayment ? {
            _id: debt.sourcePayment._id,
            paidAmount: debt.sourcePayment.paidAmount,
            paymentMethod: debt.sourcePayment.paymentMethod,
            createdAt: debt.sourcePayment.createdAt
        } : null,
        addedBy: debt.addedBy?.name || 'Unknown',
        createdAt: debt.createdAt
    }));

    // ISOLATED BALANCE CALCULATION: 
    // Net balance = Total Available Credits - Total Outstanding Debts
    // But remaining amount should show actual outstanding debt (not net)
    const openingBalance = roundMoney(Number(customer.openingBalance || 0));
    const paidDown = roundMoney(Number(customer.openingBalancePaidDown || 0));
    const creditSettled = roundMoney(Number(customer.openingBalanceCreditSettled || 0));
    const openingDebtEffect =
        openingBalance > 0 ? roundMoney(Math.max(0, openingBalance - paidDown)) : 0;
    const openingCreditEffect =
        openingBalance < 0 ? roundMoney(Math.max(0, Math.abs(openingBalance) - creditSettled)) : 0;

    const netBalance = totalAvailableCredits + openingCreditEffect - (totalOutstandingDebts + openingDebtEffect);
    
    // Calculate actual remaining amount (outstanding debt only, not net balance)
    const actualRemainingAmount = totalOutstandingDebts + openingDebtEffect;

    return {
        customer: {
            _id: customer._id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
            isFavCustomer: customer.isFavCustomer,
            openingBalance,
            openingBalanceDate:
                customer.openingBalanceDate || customer.createdAt || null,
            openingBalanceFinalized: Boolean(customer.openingBalanceFinalized),
            openingBalancePaidDown: paidDown,
            openingBalanceCreditSettled: creditSettled,
            remainingOpeningDebt: openingDebtEffect,
            remainingOpeningCredit: openingCreditEffect
        },
        summary: {
            totalSales,
            totalPaid,
            totalRemaining: actualRemainingAmount, // Use actual outstanding debt, not net balance
            totalReturns, // Now calculated from sale update logs
            totalAvailableCredits,
            totalAppliedCredits,
            totalPartiallyAppliedCredits,
            totalDebts,
            totalPaidDebts,
            totalOutstandingDebts,
            openingBalance,
            openingBalanceDate:
                customer.openingBalanceDate || customer.createdAt || null,
            openingBalancePaidDown: paidDown,
            openingBalanceCreditSettled: creditSettled,
            remainingOpeningDebt: openingDebtEffect,
            remainingOpeningCredit: openingCreditEffect,
            netBalance,
            // Credit isolation information
            totalHistoricalCredits,
            totalFutureCredits,
            creditIsolationEnabled: true,
            latestDebtDate: latestDebtDate > 0 ? new Date(latestDebtDate).toISOString() : null
        },
        sales: currentSales.map(s => ({
            _id: s._id,
            customSaleId: s.customSaleId,
            grandTotal: s.grandTotal,
            totalPaidAmount: s.totalPaidAmount || 0,
            remainingAmount: Math.max(0, (s.grandTotal || 0) - (s.totalPaidAmount || 0)),
            paymentStatus: s.paymentStatus,
            isParentSale: s.isParentSale,
            parentSale: s.parentSale,
            location: s.branch || s.warehouse,
            locationType: s.branch ? 'branch' : 'warehouse',
            salesman: s.salesman,
            createdAt: s.createdAt,
            lastPaymentDate: s.lastPaymentDate,
            dueDate: s.dueDate,
            isOverdue: s.isOverdue,
            notes: s.notes || ''
        })),
        returns: customerSaleUpdateLogs.map(log => {
            // Extract return information from the log
            const removedItems = log.changes?.saleLines?.filter(item => item.action === 'removed') || [];
            const returnValue = log.changes?.totals?.grandTotalDifference || 0;
            
            return {
                _id: log._id,
                returnQuantity: removedItems.reduce((sum, item) => sum + (item.beforeQuantity || 0), 0),
                returnPrice: returnValue,
                returnDate: log.createdAt,
                notes: log.updateReason || 'Item returned',
                sale: {
                    _id: log.sale._id,
                    customSaleId: log.sale.customSaleId
                },
                stock: {
                    _id: 'multiple', // Multiple items can be returned
                    barcode: 'multiple'
                },
                updatedBy: log.updatedBy?.name || 'Unknown',
                itemsReturned: removedItems.map(item => ({
                    variant: item.variant,
                    quantity: item.beforeQuantity,
                    price: item.beforePrice,
                    total: item.beforeTotal
                }))
            };
        }),
        payments: customerPayments.map(cp => ({
            _id: cp._id,
            paymentStatus: cp.paymentStatus,
            totalAmount: cp.totalAmount,
            paidAmount: cp.paidAmount,
            amountLeft: cp.amountLeft,
            credit: cp.credit,
            paymentMethod: cp.paymentMethod,
            transactionId: cp.transactionId,
            notes: cp.notes,
            paymentCount: cp.paymentCount,
            sale: cp.sale ? {
                _id: cp.sale._id,
                customSaleId: cp.sale.customSaleId
            } : null,
            createdAt: cp.createdAt
        })),
        appliedCredits: appliedCredits, // Detailed credit records
        debts: debts // Detailed debt records
    };
};

const getCustomerPaymentHistory = async (customerId, organizationId, totalRemainingAmount = [], options = {}) => {
    const { startDate, endDate, type, limit = 100, page = 1 } = totalRemainingAmount;

    const skip = (page - 1) * limit;

    let dateFilter = {};
    if (startDate || endDate) {
        dateFilter.createdAt = {};
        if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
        if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    const sales = await Sale.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false,
        ...dateFilter
    })
    .populate('branch warehouse salesman')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

    const customerPayments = await CustomerPayment.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false,
        ...dateFilter
    })
    .populate('sale')
    .sort({ createdAt: -1 });

    const timeline = [];

    // Only add customer payment documents to timeline (not sales)
    customerPayments.forEach(payment => {
        timeline.push({
            type: 'payment',
            date: payment.createdAt,
            amount: payment.paidAmount,
            reference: payment.sale?.customSaleId || 'N/A',
            description: `Payment received - ${payment.paidAmount}`,
            data: {
                _id: payment._id,
                paymentStatus: payment.paymentStatus,
                totalAmount: payment.totalAmount,
                paidAmount: payment.paidAmount,
                amountLeft: payment.amountLeft,
                paymentMethod: payment.paymentMethod,
                transactionId: payment.transactionId,
                notes: payment.notes,
                paymentCount: payment.paymentCount,
                sale: payment.sale
            }
        });
    });

    const obSettlements = await OpeningBalanceSettlement.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false,
        ...dateFilter
    })
        .sort({ createdAt: -1 })
        .lean();

    obSettlements.forEach((row) => {
        const isReceive = row.flow === OPENING_SETTLEMENT_FLOW.CUSTOMER_RECEIVE_OPENING_DEBT;
        timeline.push({
            type: 'opening_settlement',
            date: row.createdAt,
            amount: isReceive ? row.amount : -row.amount,
            reference: 'OPENING',
            description: isReceive
                ? `Opening balance — received ${row.amount}`
                : `Opening balance — paid out ${row.amount}`,
            data: row
        });
    });

    timeline.sort((a, b) => new Date(b.date) - new Date(a.date));

    let filteredTimeline = timeline;
    if (type && type !== 'all') {
        filteredTimeline = timeline.filter(
            (item) =>
                item.type === type ||
                (type === 'payment' && item.type === 'opening_settlement')
        );
    }

    const totalItems = timeline.length;

    return {
        timeline: filteredTimeline,
        pagination: {
            total: totalItems,
            page,
            limit,
            totalPages: Math.ceil(totalItems / limit)
        }
    };
};

const getAllCustomerPaymentsSummary = async (organizationId, options = {}) => {
    const {
        search = '',
        status = 'all',
        balanceType = 'all',
        sortBy = 'name',
        sortOrder = 'asc',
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
        .sort({ updatedAt: -1, createdAt: -1 }) // Sort by latest activity first
        .skip(skip)
        .limit(limit);

    const totalCustomers = await Customer.countDocuments(query);

    const embedLimit = Math.min(Math.max(parseInt(options.embedLimit, 10) || 25, 5), 50);

    const customersWithSummaries = await Promise.all(
        customers.map(async (customer) => {
            const summary = await getCustomerPaymentSummary(customer._id, organizationId);
            return {
                customer: summary.customer || {
                    _id: customer._id,
                    name: customer.name,
                    phone: customer.phone,
                    isActive: customer.isActive,
                    isFavCustomer: customer.isFavCustomer
                },
                summary: summary.summary,
                sales: (summary.sales || []).slice(0, embedLimit),
                payments: (summary.payments || []).slice(0, embedLimit),
                returns: (summary.returns || []).slice(0, embedLimit),
                credits: (summary.appliedCredits || []).slice(0, embedLimit),
                debts: (summary.debts || []).slice(0, embedLimit),
                error: null
            };
        })
    );

    let filteredCustomers = customersWithSummaries;
    if (balanceType !== 'all') {
        filteredCustomers = customersWithSummaries.filter(customer => {
            if (!customer.summary) return false;
            const netBalance = customer.summary.netBalance;
            
            switch (balanceType) {
                case 'credit':
                    return netBalance < 0;
                case 'debt':
                    return netBalance > 0;
                case 'balanced':
                    return netBalance === 0;
                case 'outstanding':
                    return customer.summary.totalRemaining > 0;
                default:
                    return true;
            }
        });
    }

    return {
        customers: filteredCustomers,
        pagination: {
            total: totalCustomers,
            page,
            limit,
            totalPages: Math.ceil(totalCustomers / limit)
        }
    };
};

const getCustomersWithOutstandingBalances = async (organizationId, options = {}) => {
    const {
        balanceType = 'all',
        sortBy = 'name',
        sortOrder = 'asc',
        limit = 50,
        page = 1
    } = options;

    const skip = (page - 1) * limit;

    const customers = await Customer.find({
        organization: organizationId,
        isDeleted: false
    })
    .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
    .skip(skip)
    .limit(limit);

    const totalCustomers = await Customer.countDocuments({
        organization: organizationId,
        isDeleted: false
    });

    const customersWithBalances = await Promise.all(
        customers.map(async (customer) => {
            const summary = await getCustomerPaymentSummary(customer._id, organizationId);
            return {
                customer: {
                    _id: customer._id,
                    name: customer.name,
                    phone: customer.phone
                },
                balance: summary.summary.netBalance,
                summary: summary.summary
            };
        })
    );

    let filteredCustomers = customersWithBalances;
    if (balanceType !== 'all') {
        filteredCustomers = customersWithBalances.filter(customer => {
            const balance = customer.balance;
            
            switch (balanceType) {
                case 'credit':
                    return balance > 0;  // Fixed: positive balance = credit
                case 'debt':
                    return balance < 0;  // Fixed: negative balance = debt
                case 'balanced':
                    return balance === 0;
                case 'outstanding':
                    return customer.summary.totalRemaining > 0;
                default:
                    return true;
            }
        });
    }

    return {
        customers: filteredCustomers,
        pagination: {
            total: totalCustomers,
            page,
            limit,
            totalPages: Math.ceil(totalCustomers / limit)
        }
    };
};

const roundMoney = (n) => Math.round((Number(n) || 0) * 100) / 100;

function formatLedgerPaymentDescription(paymentMethod, cashAmount, digitalAmount, digitalMethod) {
    const methodLabel = String(paymentMethod || 'cash').replace(/_/g, ' ');
    const cash = roundMoney(cashAmount || 0);
    const digital = roundMoney(digitalAmount || 0);

    if (cash > 0 && digital > 0) {
        const dm = digitalMethod ? ` (${String(digitalMethod).replace(/_/g, ' ')})` : '';
        return `Payment — mixed (cash ${cash}, digital ${digital}${dm})`;
    }
    if (digital > 0 && cash <= 0) {
        const dm = digitalMethod ? ` (${String(digitalMethod).replace(/_/g, ' ')})` : '';
        return `Payment — digital ${digital}${dm}`;
    }
    if (cash > 0) return `Payment — cash ${cash}`;
    return `Payment — ${methodLabel}`;
}

function statementStartOfDay(d) {
    const x = new Date(d);
    if (Number.isNaN(x.getTime())) return null;
    x.setHours(0, 0, 0, 0);
    return x;
}

function statementEndOfDay(d) {
    const x = new Date(d);
    if (Number.isNaN(x.getTime())) return null;
    x.setHours(23, 59, 59, 999);
    return x;
}

/**
 * Running-balance statement: debit = invoice (customer owes more), credit = payment & returns.
 * Balance = running amount customer owes (positive = outstanding receivable).
 */
const getCustomerStatementLedger = async (customerId, organizationId, query = {}) => {
    const customer = await Customer.findById(customerId).lean();
    if (!customer) throw new Error('Customer not found');

    const fromRaw = query.from || query.startDate;
    const toRaw = query.to || query.endDate;
    const fromDate = fromRaw ? statementStartOfDay(new Date(fromRaw)) : null;
    const toDate = toRaw ? statementEndOfDay(new Date(toRaw)) : null;

    const typesFilter = String(query.types || 'sale,payment,return')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
    const allowSale = typesFilter.includes('sale');
    const allowPayment = typesFilter.includes('payment');
    const allowReturn = typesFilter.includes('return');

    const parentSales = await Sale.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false,
        isParentSale: true
    })
        .populate('branch warehouse salesman')
        .sort({ createdAt: -1 });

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

    const events = [];

    const customerOpening = roundMoney(Number(customer.openingBalance || 0));
    if (customerOpening !== 0) {
        const openingDate = customer.openingBalanceDate || customer.createdAt || new Date();
        const openingTs = new Date(openingDate).getTime();
        events.push({
            sortTime: openingTs,
            date: openingDate,
            type: 'opening_balance',
            saleId: null,
            invoiceId: 'OPENING',
            description: 'Initial opening balance',
            debit: customerOpening > 0 ? customerOpening : 0,
            credit: customerOpening < 0 ? Math.abs(customerOpening) : 0
        });
    }

    if (allowSale) {
        for (const s of currentSales) {
            const gt = roundMoney(s.grandTotal || 0);
            if (gt <= 0) continue;
            const d = new Date(s.createdAt);
            events.push({
                sortTime: d.getTime(),
                date: s.createdAt,
                type: 'sale',
                saleId: s._id,
                invoiceId: s.customSaleId || '—',
                description: 'Invoice (sale)',
                debit: gt,
                credit: 0
            });
        }
    }

    const customerPayments = await CustomerPayment.find({
        customer: customerId,
        organization: organizationId,
        isDeleted: false
    })
        .populate('sale', 'customSaleId')
        .lean();

    if (allowPayment) {
        for (const cp of customerPayments) {
            const saleRef = cp.sale?.customSaleId || '—';
            const instList = cp.installments && cp.installments.length > 0 ? cp.installments : null;
            if (instList) {
                for (const inst of instList) {
                    const amt = roundMoney(
                        inst.amount != null
                            ? inst.amount
                            : Number(inst.cashAmount || 0) + Number(inst.digitalAmount || 0)
                    );
                    if (amt <= 0) continue;
                    const idate = inst.createdAt ? new Date(inst.createdAt) : new Date(cp.createdAt);
                    events.push({
                        sortTime: idate.getTime(),
                        date: inst.createdAt || cp.createdAt,
                        type: 'payment',
                        saleId: cp.sale?._id || null,
                        invoiceId: saleRef,
                        description: formatLedgerPaymentDescription(
                            inst.paymentMethod || cp.paymentMethod || 'cash',
                            inst.cashAmount,
                            inst.digitalAmount,
                            inst.digitalPaymentMethod || cp.paymentMethodDetails
                        ),
                        debit: 0,
                        credit: amt
                    });
                }
            } else {
                const amt = roundMoney(cp.paidAmount || 0);
                if (amt <= 0) continue;
                const d = new Date(cp.createdAt);
                events.push({
                    sortTime: d.getTime(),
                    date: cp.createdAt,
                    type: 'payment',
                    saleId: cp.sale?._id || null,
                    invoiceId: saleRef,
                    description: formatLedgerPaymentDescription(
                        cp.paymentMethod || 'cash',
                        cp.paymentMethod === 'mixed' ? 0 : amt,
                        cp.paymentMethod === 'mixed' ? amt : 0,
                        cp.paymentMethodDetails
                    ),
                    debit: 0,
                    credit: amt
                });
            }
        }

        const obSettlements = await OpeningBalanceSettlement.find({
            customer: customerId,
            organization: organizationId,
            isDeleted: false
        }).lean();

        for (const row of obSettlements) {
            const amt = roundMoney(row.amount || 0);
            if (amt <= 0) continue;
            const d = new Date(row.createdAt);
            const base = {
                sortTime: d.getTime(),
                date: row.createdAt,
                type: 'opening_settlement',
                saleId: null,
                invoiceId: 'OPENING'
            };
            if (row.flow === OPENING_SETTLEMENT_FLOW.CUSTOMER_RECEIVE_OPENING_DEBT) {
                events.push({
                    ...base,
                    description: 'Settlement — payment toward opening balance',
                    debit: 0,
                    credit: amt
                });
            } else if (row.flow === OPENING_SETTLEMENT_FLOW.CUSTOMER_PAYOUT_OPENING_CREDIT) {
                events.push({
                    ...base,
                    description: 'Settlement — payout toward opening balance (customer credit)',
                    debit: amt,
                    credit: 0
                });
            }
        }
    }

    if (allowReturn) {
        const SaleUpdateLog = require('../models/sale-update-log-model');
        const saleUpdateLogs = await SaleUpdateLog.find({
            organization: organizationId,
            isDeleted: false,
            'changes.saleLines.action': 'removed'
        })
            .populate({
                path: 'sale',
                match: { customer: customerId }
            })
            .sort({ createdAt: 1 })
            .lean();

        const customerLogs = saleUpdateLogs.filter((log) => log.sale != null);
        for (const log of customerLogs) {
            const rv = roundMoney(Math.abs(Number(log.changes?.totals?.grandTotalDifference || 0)));
            if (rv <= 0) continue;
            const d = new Date(log.createdAt);
            events.push({
                sortTime: d.getTime(),
                date: log.createdAt,
                type: 'return',
                saleId: log.sale?._id || null,
                invoiceId: log.sale?.customSaleId || '—',
                description: log.updateReason || 'Return / adjustment',
                debit: 0,
                credit: rv
            });
        }
    }

    events.sort((a, b) => {
        if (a.sortTime !== b.sortTime) return a.sortTime - b.sortTime;
        const order = { opening_balance: -1, sale: 0, opening_settlement: 1, return: 2, payment: 3 };
        return (order[a.type] ?? 9) - (order[b.type] ?? 9);
    });

    const fromTs = fromDate ? fromDate.getTime() : null;
    const toTs = toDate ? toDate.getTime() : null;

    let openingBalance = 0;
    const periodEvents = [];

    for (const e of events) {
        const t = e.sortTime;
        if (fromTs !== null && t < fromTs) {
            openingBalance += e.debit - e.credit;
        } else if ((fromTs === null || t >= fromTs) && (toTs === null || t <= toTs)) {
            periodEvents.push(e);
        }
    }

    openingBalance = roundMoney(openingBalance);

    let running = openingBalance;
    const rows = periodEvents.map((e, idx) => {
        running = roundMoney(running + e.debit - e.credit);
        return {
            srNo: idx + 1,
            date: e.date,
            saleId: e.saleId || null,
            invoiceId: e.invoiceId,
            description: e.description,
            type: e.type,
            debit: e.debit,
            credit: e.credit,
            balance: running
        };
    });

    const closingBalance = rows.length > 0 ? rows[rows.length - 1].balance : openingBalance;

    /** When from/to are omitted, UI/print still need a period: first and last movement in the result set. */
    let reportFromIso = fromDate ? fromDate.toISOString() : null;
    let reportToIso = toDate ? toDate.toISOString() : null;
    if (periodEvents.length > 0) {
        if (!reportFromIso) {
            reportFromIso = statementStartOfDay(new Date(periodEvents[0].sortTime)).toISOString();
        }
        if (!reportToIso) {
            reportToIso = statementEndOfDay(
                new Date(periodEvents[periodEvents.length - 1].sortTime)
            ).toISOString();
        }
    }

    return {
        customer: {
            _id: customer._id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
            isFavCustomer: customer.isFavCustomer
        },
        filters: {
            from: fromDate ? fromDate.toISOString() : null,
            to: toDate ? toDate.toISOString() : null,
            types: typesFilter
        },
        reportRange: {
            from: reportFromIso,
            to: reportToIso
        },
        openingBalance,
        closingBalance,
        totalsInPeriod: {
            debit: roundMoney(periodEvents.reduce((s, e) => s + e.debit, 0)),
            credit: roundMoney(periodEvents.reduce((s, e) => s + e.credit, 0))
        },
        rows,
        legend:
            'Debit = invoice total (increases balance owed). Credit = payments and returns (decreases balance). Positive balance = customer still owes.'
    };
};

const CustomerPaymentServices = {
    createCustomerPayment,
    getCustomerPaymentById,
    getAllCustomerPayments,
    getNumberOfCustomerPayments,
    getCustomerPayment,
    updateCustomerPaymentById,
    deleteCustomerPaymentById,
    dropCustomerPaymentCollection,
    getCustomerPaymentsByCustomer,
    getCustomerPaymentBySale,
    getCustomerPaymentSummary,
    getCustomerPaymentHistory,
    getAllCustomerPaymentsSummary,
    getCustomersWithOutstandingBalances,
    getCustomerStatementLedger
};

module.exports = CustomerPaymentServices;