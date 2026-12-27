const Purchase = require('../models/purchase-model');
const PurchaseReturn = require('../models/purchase-return-model');
const InventoryPayment = require('../models/inventory-payment-model');
const AppliedCredit = require('../models/applied-credit-model');
const Supplier = require('../models/supplier');
const { OpeningBalanceSettlement, OPENING_SETTLEMENT_FLOW } = require('../models/opening-balance-settlement-model');
const CONSTANT_ENUM = require('../helpers/constant-enums');

class SupplierPaymentService {
    static normalizeLedgerPurchaseId(raw) {
        if (!raw) return null;
        if (typeof raw === 'string') return raw;
        if (typeof raw === 'object') {
            if (raw._id) return String(raw._id);
            if (typeof raw.toString === 'function') {
                const s = String(raw);
                return s && s !== '[object Object]' ? s : null;
            }
        }
        return null;
    }
    static statementStartOfDay(d) {
        const x = new Date(d);
        if (Number.isNaN(x.getTime())) return null;
        x.setHours(0, 0, 0, 0);
        return x;
    }

    static statementEndOfDay(d) {
        const x = new Date(d);
        if (Number.isNaN(x.getTime())) return null;
        x.setHours(23, 59, 59, 999);
        return x;
    }
    /**
     * Get comprehensive supplier payment summary
     * @param {string} supplierId - The supplier ID
     * @param {string} organizationId - The organization ID
     * @returns {Object} - Complete payment summary
     */
    static async getSupplierPaymentSummary(supplierId, organizationId) {
        try {
            const supplier = await Supplier.findById(supplierId);
            if (!supplier) {
                throw new Error('Supplier not found');
            }

            // Get all purchases for this supplier (regardless of status)
            const purchases = await Purchase.find({
                supplier: supplierId,
                organization: organizationId,
                isDeleted: false
            }).populate('warehouse branch');

            // Get all returns for this supplier
            const returns = await PurchaseReturn.find({
                purchase: { $in: purchases.map((p) => p._id) },
                organization: organizationId
            }).populate('purchase stock');

            // Get all payments for this supplier
            const payments = await InventoryPayment.find({
                supplier: supplierId,
                organization: organizationId,
                isDeleted: false,
                type: 'payment'
            }).populate('purchase');

            // Get all applied credits for this supplier
            const appliedCredits = await AppliedCredit.find({
                supplier: supplierId,
                organization: organizationId,
                isDeleted: false
            }).populate('purchase return appliedToPurchase');

            // Calculate totals
            const totalPurchases = purchases.reduce((sum, p) => sum + p.totalAmount, 0);
            const totalPaid = purchases.reduce((sum, p) => sum + p.paidAmount, 0);
            const totalRemaining = purchases.reduce((sum, p) => sum + p.remainingAmount, 0);
            const totalReturns = returns.reduce((sum, r) => sum + r.returnPrice, 0);
            const totalPayments = payments.reduce((sum, p) => sum + p.paidAmount, 0);
            const totalAvailableCredits = appliedCredits.filter((ac) => ac.status === 'available' || ac.status === 'partiallyApplied').reduce((sum, ac) => sum + ac.remainingCredit, 0);
            const totalAppliedCredits = appliedCredits.filter((ac) => ac.status === 'applied' || ac.status === 'partiallyApplied').reduce((sum, ac) => sum + ac.appliedAmount, 0);
            const openingBalance = Number(supplier.openingBalance || 0);
            const roundM = (n) => Math.round((Number(n) || 0) * 100) / 100;
            const paidDown = roundM(Number(supplier.openingBalancePaidDown || 0));
            const creditSettled = roundM(Number(supplier.openingBalanceCreditSettled || 0));
            const ob = roundM(openingBalance);
            const openingEffective = ob > 0 ? roundM(Math.max(0, ob - paidDown)) : roundM(ob + creditSettled);

            // Calculate net balance (positive = we owe supplier, negative = supplier owes us)
            const netBalance = totalRemaining - totalAvailableCredits + openingEffective;

            return {
                success: true,
                supplier: {
                    _id: supplier._id,
                    name: supplier.name,
                    companyName: supplier.companyName,
                    phone: supplier.phone,
                    email: supplier.email,
                    openingBalance: ob,
                    openingBalanceDate: supplier.openingBalanceDate || supplier.createdAt || null,
                    openingBalanceFinalized: Boolean(supplier.openingBalanceFinalized),
                    openingBalancePaidDown: paidDown,
                    openingBalanceCreditSettled: creditSettled,
                    remainingOpeningPayable: ob > 0 ? openingEffective : 0,
                    remainingOpeningReceivable: ob < 0 ? roundM(Math.max(0, Math.abs(ob) - creditSettled)) : 0
                },
                summary: {
                    totalPurchases,
                    totalPaid,
                    totalRemaining,
                    totalReturns,
                    totalPayments,
                    totalAvailableCredits,
                    totalAppliedCredits,
                    openingBalance,
                    openingBalanceDate: supplier.openingBalanceDate || supplier.createdAt || null,
                    openingBalanceFinalized: Boolean(supplier.openingBalanceFinalized),
                    openingBalancePaidDown: paidDown,
                    openingBalanceCreditSettled: creditSettled,
                    remainingOpeningPayable: ob > 0 ? openingEffective : 0,
                    remainingOpeningReceivable: ob < 0 ? roundM(Math.max(0, Math.abs(ob) - creditSettled)) : 0,
                    netBalance
                },
                purchases: purchases.map((p) => ({
                    _id: p._id,
                    referenceNumber: p.referenceNumber,
                    totalAmount: p.totalAmount,
                    paidAmount: p.paidAmount,
                    remainingAmount: p.remainingAmount,
                    paymentStatus: p.paymentStatus,
                    paymentMethod: p.paymentMethod,
                    paymentDueDate: p.paymentDueDate,
                    location: p.warehouse || p.branch,
                    locationType: p.warehouse ? 'warehouse' : 'branch',
                    createdAt: p.createdAt,
                    notes: p.notes
                })),
                returns: returns.map((r) => ({
                    _id: r._id,
                    returnQuantity: r.returnQuantity,
                    returnPrice: r.returnPrice,
                    returnDate: r.returnDate,
                    notes: r.notes,
                    purchase: {
                        _id: r.purchase._id,
                        referenceNumber: r.purchase.referenceNumber
                    },
                    stock: {
                        _id: r.stock._id,
                        barcode: r.stock.barcode
                    }
                })),
                payments: payments.map((p) => ({
                    _id: p._id,
                    paymentNumber: p.paymentNumber,
                    paidAmount: p.paidAmount,
                    paymentMethod: p.paymentMethod,
                    digitalTransactionId: p.digitalTransactionId,
                    notes: p.notes,
                    purchase: p.purchase
                        ? {
                              _id: p.purchase._id,
                              referenceNumber: p.purchase.referenceNumber
                          }
                        : null,
                    createdAt: p.createdAt
                })),
                appliedCredits: appliedCredits.map((ac) => ({
                    _id: ac._id,
                    creditAmount: ac.creditAmount,
                    remainingCredit: ac.remainingCredit,
                    appliedAmount: ac.appliedAmount,
                    status: ac.status,
                    notes: ac.notes,
                    purchase: {
                        _id: ac.purchase._id,
                        referenceNumber: ac.purchase.referenceNumber
                    },
                    return: ac.return
                        ? {
                              _id: ac.return._id,
                              returnPrice: ac.return.returnPrice
                          }
                        : null,
                    appliedToPurchase: ac.appliedToPurchase
                        ? {
                              _id: ac.appliedToPurchase._id,
                              referenceNumber: ac.appliedToPurchase.referenceNumber
                          }
                        : null,
                    createdAt: ac.createdAt
                }))
            };
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get all suppliers with their payment summaries
     * @param {string} organizationId - The organization ID
     * @param {Object} filters - Optional filters
     * @returns {Object} - List of suppliers with payment summaries
     */
    static async getAllSuppliersPaymentSummary(organizationId, filters = {}) {
        try {
            const { search, status, balanceType, sortBy, sortOrder, limit = 50, page = 1 } = filters;
            const skip = (page - 1) * limit;

            // Build query
            let query = {
                organization: organizationId,
                isDeleted: false
            };

            if (search) {
                query.$or = [{ name: { $regex: search, $options: 'i' } }, { companyName: { $regex: search, $options: 'i' } }];
            }

            if (status) {
                query.isActive = status === 'active';
            }

            // Get all suppliers first (we'll filter by balance type after getting summaries)
            const suppliers = await Supplier.find(query).sort({ name: 1 });

            const totalSuppliers = await Supplier.countDocuments(query);

            const embedLimit = Math.min(Math.max(parseInt(filters.embedLimit, 10) || 25, 5), 50);

            // Get payment summaries for each supplier (include child rows for list/AI views)
            let suppliersWithPayments = await Promise.all(
                suppliers.map(async (supplier) => {
                    const summary = await this.getSupplierPaymentSummary(supplier._id, organizationId);
                    if (!summary.success) {
                        return {
                            supplier: {
                                _id: supplier._id,
                                name: supplier.name,
                                companyName: supplier.companyName,
                                phone: supplier.phone,
                                email: supplier.email,
                                isActive: supplier.isActive,
                                creditLimit: supplier.creditLimit,
                                paymentTerms: supplier.paymentTerms
                            },
                            summary: null,
                            purchases: [],
                            payments: [],
                            returns: [],
                            appliedCredits: [],
                            error: summary.error
                        };
                    }
                    return {
                        supplier: summary.supplier || {
                            _id: supplier._id,
                            name: supplier.name,
                            companyName: supplier.companyName,
                            phone: supplier.phone,
                            email: supplier.email,
                            isActive: supplier.isActive,
                            creditLimit: supplier.creditLimit,
                            paymentTerms: supplier.paymentTerms
                        },
                        summary: summary.summary,
                        purchases: (summary.purchases || []).slice(0, embedLimit),
                        payments: (summary.payments || []).slice(0, embedLimit),
                        returns: (summary.returns || []).slice(0, embedLimit),
                        appliedCredits: (summary.appliedCredits || []).slice(0, embedLimit),
                        error: null
                    };
                })
            );

            // Filter by balance type if specified
            if (balanceType) {
                suppliersWithPayments = suppliersWithPayments.filter((supplier) => {
                    if (!supplier.summary) return false;
                    const netBalance = supplier.summary.netBalance || 0;

                    switch (balanceType) {
                        case 'credit':
                            return netBalance < 0; // Supplier owes us money
                        case 'debt':
                            return netBalance > 0; // We owe supplier money
                        case 'balanced':
                            return netBalance === 0; // Balanced
                        case 'outstanding':
                            return netBalance !== 0; // Any outstanding balance
                        default:
                            return true;
                    }
                });
            }

            // Sort by specified field if provided
            if (sortBy) {
                const order = sortOrder === 'desc' ? -1 : 1;
                suppliersWithPayments.sort((a, b) => {
                    let aValue, bValue;

                    switch (sortBy) {
                        case 'name':
                            aValue = a.supplier.name?.toLowerCase() || '';
                            bValue = b.supplier.name?.toLowerCase() || '';
                            break;
                        case 'netBalance':
                            aValue = a.summary?.netBalance || 0;
                            bValue = b.summary?.netBalance || 0;
                            break;
                        case 'totalPurchases':
                            aValue = a.summary?.totalPurchases || 0;
                            bValue = b.summary?.totalPurchases || 0;
                            break;
                        case 'totalRemaining':
                            aValue = a.summary?.totalRemaining || 0;
                            bValue = b.summary?.totalRemaining || 0;
                            break;
                        default:
                            return 0;
                    }

                    if (aValue < bValue) return -1 * order;
                    if (aValue > bValue) return 1 * order;
                    return 0;
                });
            }

            // Apply pagination after filtering and sorting
            const totalFiltered = suppliersWithPayments.length;
            const paginatedSuppliers = suppliersWithPayments.slice(skip, skip + limit);

            return {
                success: true,
                suppliers: paginatedSuppliers,
                pagination: {
                    total: totalFiltered,
                    page,
                    limit,
                    totalPages: Math.ceil(totalFiltered / limit)
                }
            };
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get detailed payment history for a supplier
     * @param {string} supplierId - The supplier ID
     * @param {string} organizationId - The organization ID
     * @param {Object} filters - Optional filters
     * @returns {Object} - Detailed payment history
     */
    static async getSupplierPaymentHistory(supplierId, organizationId, filters = {}) {
        try {
            const { startDate, endDate, type, limit = 100, page = 1 } = filters;
            const skip = (page - 1) * limit;

            // Get purchases (regardless of status)
            let purchaseQuery = {
                supplier: supplierId,
                organization: organizationId,
                isDeleted: false
            };

            if (startDate || endDate) {
                purchaseQuery.createdAt = {};
                if (startDate) purchaseQuery.createdAt.$gte = new Date(startDate);
                if (endDate) purchaseQuery.createdAt.$lte = new Date(endDate);
            }

            const purchases = await Purchase.find(purchaseQuery).populate('warehouse branch').skip(skip).limit(limit).sort({ createdAt: -1 });

            // Get returns
            const purchaseIds = purchases.map((p) => p._id);
            const returns = await PurchaseReturn.find({
                purchase: { $in: purchaseIds },
                organization: organizationId
            }).populate('purchase stock');

            // Get payments
            let paymentQuery = {
                supplier: supplierId,
                organization: organizationId,
                isDeleted: false
            };

            if (type) {
                paymentQuery.type = type;
            }

            if (startDate || endDate) {
                paymentQuery.createdAt = {};
                if (startDate) paymentQuery.createdAt.$gte = new Date(startDate);
                if (endDate) paymentQuery.createdAt.$lte = new Date(endDate);
            }

            const payments = await InventoryPayment.find(paymentQuery).populate('purchase').skip(skip).limit(limit).sort({ createdAt: -1 });

            // Get applied credits
            const appliedCredits = await AppliedCredit.find({
                supplier: supplierId,
                organization: organizationId,
                isDeleted: false
            }).populate('purchase return appliedToPurchase');
            const supplier = await Supplier.findById(supplierId).lean();

            // Combine all transactions into a timeline
            const timeline = [];

            const openingBalance = Number(supplier?.openingBalance || 0);
            if (openingBalance !== 0) {
                timeline.push({
                    type: 'opening_balance',
                    date: supplier?.openingBalanceDate || supplier?.createdAt || new Date(),
                    amount: openingBalance,
                    reference: 'OPENING',
                    description: 'Initial opening balance',
                    data: {
                        supplierId,
                        openingBalance
                    }
                });
            }

            // Add purchases
            purchases.forEach((purchase) => {
                timeline.push({
                    type: 'purchase',
                    date: purchase.createdAt,
                    amount: purchase.totalAmount,
                    reference: purchase.referenceNumber,
                    description: `Purchase - ${purchase.warehouse?.name || purchase.branch?.name}`,
                    remainingAmount: purchase.remainingAmount,
                    paymentStatus: purchase.paymentStatus,
                    data: purchase
                });
            });

            // Add returns
            returns.forEach((returnItem) => {
                timeline.push({
                    type: 'return',
                    date: returnItem.returnDate,
                    amount: -returnItem.returnPrice, // Negative because it reduces our debt
                    reference: returnItem.purchase.referenceNumber,
                    description: `Return - ${returnItem.returnQuantity} units`,
                    data: returnItem
                });
            });

            // Add payments
            payments.forEach((payment) => {
                timeline.push({
                    type: 'payment',
                    date: payment.createdAt,
                    amount: -payment.paidAmount, // Negative because it reduces our debt
                    reference: payment.paymentNumber,
                    description: `Payment - ${payment.paymentMethod}`,
                    data: payment
                });
            });

            const supObSettlements = await OpeningBalanceSettlement.find({
                supplier: supplierId,
                organization: organizationId,
                isDeleted: false
            })
                .sort({ createdAt: -1 })
                .lean();

            supObSettlements.forEach((row) => {
                const isPay = row.flow === OPENING_SETTLEMENT_FLOW.SUPPLIER_PAY_OPENING_DEBT;
                timeline.push({
                    type: 'opening_settlement',
                    date: row.createdAt,
                    amount: isPay ? -row.amount : row.amount,
                    reference: 'OPENING',
                    description: isPay ? `Opening balance — paid supplier ${row.amount}` : `Opening balance — received from supplier ${row.amount}`,
                    data: row
                });
            });

            // Add applied credits
            appliedCredits.forEach((credit) => {
                if (credit.appliedToPurchase) {
                    timeline.push({
                        type: 'credit_applied',
                        date: credit.updatedAt,
                        amount: -credit.appliedAmount, // Negative because it reduces our debt
                        reference: credit.appliedToPurchase.referenceNumber,
                        description: `Credit Applied - ${credit.notes}`,
                        data: credit
                    });
                }
            });

            // Sort timeline by date
            timeline.sort((a, b) => new Date(b.date) - new Date(a.date));

            let filteredTimeline = timeline;
            if (type && type !== 'all') {
                filteredTimeline = timeline.filter((item) => item.type === type || (type === 'payment' && item.type === 'opening_settlement'));
            }

            return {
                success: true,
                timeline: filteredTimeline,
                summary: {
                    totalPurchases: purchases.length,
                    totalReturns: returns.length,
                    totalPayments: payments.length,
                    totalAppliedCredits: appliedCredits.filter((ac) => ac.appliedToPurchase).length
                }
            };
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    static async getSupplierStatementLedger(supplierId, organizationId, query = {}) {
        const supplier = await Supplier.findById(supplierId).lean();
        if (!supplier) throw new Error('Supplier not found');

        const roundMoney = (n) => Math.round((Number(n) || 0) * 100) / 100;
        const fromRaw = query.from || query.startDate;
        const toRaw = query.to || query.endDate;
        const fromDate = fromRaw ? SupplierPaymentService.statementStartOfDay(new Date(fromRaw)) : null;
        const toDate = toRaw ? SupplierPaymentService.statementEndOfDay(new Date(toRaw)) : null;

        const typesFilter = String(query.types || 'purchase,payment,return')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
        const allowPurchase = typesFilter.includes('purchase');
        const allowPayment = typesFilter.includes('payment');
        const allowReturn = typesFilter.includes('return');

        const events = [];

        const supplierOpening = roundMoney(Number(supplier.openingBalance || 0));
        if (supplierOpening !== 0) {
            const openingDate = supplier.openingBalanceDate || supplier.createdAt || new Date();
            const openingTs = new Date(openingDate).getTime();
            events.push({
                sortTime: openingTs,
                date: openingDate,
                type: 'opening_balance',
                purchaseId: null,
                invoiceId: 'OPENING',
                description: 'Initial opening balance',
                debit: supplierOpening > 0 ? supplierOpening : 0,
                credit: supplierOpening < 0 ? Math.abs(supplierOpening) : 0
            });
        }

        const purchases = await Purchase.find({
            supplier: supplierId,
            organization: organizationId,
            isDeleted: false
        })
            .populate('warehouse branch')
            .sort({ createdAt: 1 })
            .lean();

        if (allowPurchase) {
            for (const p of purchases) {
                const total = roundMoney(p.totalAmount || 0);
                if (total <= 0) continue;
                const d = new Date(p.createdAt);
                events.push({
                    sortTime: d.getTime(),
                    date: p.createdAt,
                    type: 'purchase',
                    purchaseId: p._id,
                    invoiceId: p.referenceNumber || '—',
                    description: `Purchase - ${p.warehouse?.name || p.branch?.name || 'N/A'}`,
                    debit: total,
                    credit: 0
                });
            }
        }

        const payments = await InventoryPayment.find({
            supplier: supplierId,
            organization: organizationId,
            isDeleted: false,
            type: 'payment'
        })
            .populate('purchase', 'referenceNumber')
            .sort({ createdAt: 1 })
            .lean();

        if (allowPayment) {
            for (const pay of payments) {
                const amount = roundMoney(pay.paidAmount || pay.totalAmount || 0);
                if (amount <= 0) continue;
                const d = new Date(pay.createdAt);
                events.push({
                    sortTime: d.getTime(),
                    date: pay.createdAt,
                    type: 'payment',
                    purchaseId: pay.purchase?._id || null,
                    invoiceId: pay.purchase?.referenceNumber || '—',
                    description: `Payment - ${pay.paymentMethod || 'cash'}`,
                    debit: 0,
                    credit: amount
                });
            }

            const supObRows = await OpeningBalanceSettlement.find({
                supplier: supplierId,
                organization: organizationId,
                isDeleted: false
            }).lean();

            for (const row of supObRows) {
                const amt = roundMoney(row.amount || 0);
                if (amt <= 0) continue;
                const d = new Date(row.createdAt);
                if (row.flow === OPENING_SETTLEMENT_FLOW.SUPPLIER_PAY_OPENING_DEBT) {
                    events.push({
                        sortTime: d.getTime(),
                        date: row.createdAt,
                        type: 'opening_settlement',
                        purchaseId: null,
                        invoiceId: 'OPENING',
                        description: 'Settlement — payment toward opening balance',
                        debit: 0,
                        credit: amt
                    });
                } else if (row.flow === OPENING_SETTLEMENT_FLOW.SUPPLIER_RECEIVE_OPENING_CREDIT) {
                    events.push({
                        sortTime: d.getTime(),
                        date: row.createdAt,
                        type: 'opening_settlement',
                        purchaseId: null,
                        invoiceId: 'OPENING',
                        description: 'Settlement — received from supplier (opening credit)',
                        debit: amt,
                        credit: 0
                    });
                }
            }
        }

        if (allowReturn) {
            const purchaseIds = purchases.map((p) => p._id);
            const returns = await PurchaseReturn.find({
                purchase: { $in: purchaseIds },
                organization: organizationId
            })
                .populate('purchase', 'referenceNumber')
                .sort({ returnDate: 1, createdAt: 1 })
                .lean();

            for (const r of returns) {
                const amount = roundMoney(r.returnPrice || 0);
                if (amount <= 0) continue;
                const d = new Date(r.returnDate || r.createdAt);
                events.push({
                    sortTime: d.getTime(),
                    date: r.returnDate || r.createdAt,
                    type: 'return',
                    purchaseId: r.purchase?._id || null,
                    invoiceId: r.purchase?.referenceNumber || '—',
                    description: r.notes || 'Purchase return',
                    debit: 0,
                    credit: amount
                });
            }
        }

        events.sort((a, b) => {
            if (a.sortTime !== b.sortTime) return a.sortTime - b.sortTime;
            const order = { opening_balance: -1, purchase: 0, opening_settlement: 1, return: 2, payment: 3 };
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
                purchaseId: SupplierPaymentService.normalizeLedgerPurchaseId(e.purchaseId),
                invoiceId: e.invoiceId,
                description: e.description,
                type: e.type,
                debit: e.debit,
                credit: e.credit,
                balance: running
            };
        });

        const closingBalance = rows.length > 0 ? rows[rows.length - 1].balance : openingBalance;
        let reportFromIso = fromDate ? fromDate.toISOString() : null;
        let reportToIso = toDate ? toDate.toISOString() : null;
        if (periodEvents.length > 0) {
            if (!reportFromIso) {
                reportFromIso = SupplierPaymentService.statementStartOfDay(new Date(periodEvents[0].sortTime)).toISOString();
            }
            if (!reportToIso) {
                reportToIso = SupplierPaymentService.statementEndOfDay(new Date(periodEvents[periodEvents.length - 1].sortTime)).toISOString();
            }
        }

        return {
            supplier: {
                _id: supplier._id,
                name: supplier.name,
                companyName: supplier.companyName,
                phone: supplier.phone,
                email: supplier.email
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
            legend: 'Debit = purchase total (increases payable). Credit = payments and returns (decreases payable). Positive balance = you still owe supplier.'
        };
    }

    /**
     * Get suppliers with outstanding balances
     * @param {string} organizationId - The organization ID
     * @param {Object} filters - Optional filters
     * @returns {Object} - Suppliers with outstanding balances
     */
    static async getSuppliersWithOutstandingBalances(organizationId, filters = {}) {
        try {
            const { balanceType = 'all', sortBy = 'name', sortOrder = 'asc', limit = 50, page = 1 } = filters;
            const skip = (page - 1) * limit;

            // Get all suppliers first (we'll filter by balance type after getting summaries)
            const suppliers = await Supplier.find({
                organization: organizationId,
                isDeleted: false
            }).sort({ name: 1 });

            const suppliersWithBalances = await Promise.all(
                suppliers.map(async (supplier) => {
                    const summary = await this.getSupplierPaymentSummary(supplier._id, organizationId);

                    if (!summary.success) {
                        return null;
                    }

                    const { netBalance } = summary.summary;

                    return {
                        supplier: {
                            _id: supplier._id,
                            name: supplier.name,
                            companyName: supplier.companyName,
                            phone: supplier.phone,
                            email: supplier.email
                        },
                        balance: netBalance,
                        summary: summary.summary
                    };
                })
            );

            // Remove null values
            let filteredSuppliers = suppliersWithBalances.filter((s) => s !== null);

            // Filter based on balance type
            if (balanceType !== 'all') {
                filteredSuppliers = filteredSuppliers.filter((supplier) => {
                    const balance = supplier.balance || 0;

                    switch (balanceType) {
                        case 'credit':
                            return balance < 0; // Supplier owes us money
                        case 'debt':
                            return balance > 0; // We owe supplier money
                        case 'balanced':
                            return balance === 0; // Balanced
                        case 'outstanding':
                            return balance !== 0; // Any outstanding balance
                        default:
                            return true;
                    }
                });
            }

            // Sort by specified field if provided
            if (sortBy) {
                const order = sortOrder === 'desc' ? -1 : 1;
                filteredSuppliers.sort((a, b) => {
                    let aValue, bValue;

                    switch (sortBy) {
                        case 'name':
                            aValue = a.supplier.name?.toLowerCase() || '';
                            bValue = b.supplier.name?.toLowerCase() || '';
                            break;
                        case 'netBalance':
                            aValue = a.balance || 0;
                            bValue = b.balance || 0;
                            break;
                        default:
                            return 0;
                    }

                    if (aValue < bValue) return -1 * order;
                    if (aValue > bValue) return 1 * order;
                    return 0;
                });
            }

            // Apply pagination after filtering and sorting
            const totalFiltered = filteredSuppliers.length;
            const paginatedSuppliers = filteredSuppliers.slice(skip, skip + limit);

            return {
                success: true,
                suppliers: paginatedSuppliers,
                pagination: {
                    total: totalFiltered,
                    page,
                    limit,
                    totalPages: Math.ceil(totalFiltered / limit)
                },
                summary: {
                    totalSuppliers: totalFiltered,
                    totalDebt: filteredSuppliers.filter((s) => s.balance > 0).reduce((sum, s) => sum + s.balance, 0),
                    totalCredit: filteredSuppliers.filter((s) => s.balance < 0).reduce((sum, s) => sum + Math.abs(s.balance), 0)
                }
            };
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }
}

module.exports = SupplierPaymentService;
