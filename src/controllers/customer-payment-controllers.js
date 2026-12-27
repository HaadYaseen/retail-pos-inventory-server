const { cleanEmptyStrings } = require('../utils/common');
const { ErrorHandler } = require('../utils/error-handler');
const CustomerPaymentServices = require('../services/customer-payment-services');
const OpeningBalanceSettlementServices = require('../services/opening-balance-settlement-services');
const CustomerPayment = require('../models/customer-payment-model');
const Sale = require('../models/new-sales-model');
const Customer = require('../models/customer-model');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const { wrapAsync } = require('../utils/wrapAsync');
const mongoose = require('mongoose');
const { findCustomerPaymentLeanForSaleChain, findCustomerPaymentDocumentForSaleChain } = require('../utils/customer-payment-sale-chain');

const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ status: true, data, message });
};

const getAllCustomersPaymentSummary = wrapAsync(async (req, res) => {
    const user = req.user;
    const { search, status, balanceType, sortBy, sortOrder, limit, page } = req.query;

    const filter = {
        search,
        status,
        balanceType,
        sortBy,
        sortOrder,
        limit: parseInt(limit) || 50,
        page: parseInt(page) || 1
    };

    const result = await CustomerPaymentServices.getAllCustomerPaymentsSummary(user?.organization?._id || user?.organization, filter);

    sendResponse(res, result, 'Customers payment summary retrieved successfully');
});

const getCustomerPaymentSummary = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;

    if (!customerId) throw new ErrorHandler(400, 'Customer ID is required');

    const result = await CustomerPaymentServices.getCustomerPaymentSummary(customerId, user?.organization?._id || user?.organization);

    sendResponse(res, result, 'Customer payment summary retrieved successfully');
});

const getCustomerPaymentHistory = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;
    const { startDate, endDate, type, limit, page } = req.query;

    const options = {
        startDate,
        endDate,
        type,
        limit: parseInt(limit) || 100,
        page: parseInt(page) || 1
    };

    const result = await CustomerPaymentServices.getCustomerPaymentHistory(customerId, user?.organization?._id || user?.organization, options);

    sendResponse(res, result, 'Customer payment history retrieved successfully');
});

const getCustomerStatementLedger = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;
    const { from, to, startDate, endDate, types } = req.query;

    const result = await CustomerPaymentServices.getCustomerStatementLedger(customerId, user?.organization?._id || user?.organization, { from, to, startDate, endDate, types });

    sendResponse(res, result, 'Customer statement ledger retrieved successfully');
});

const getCustomersWithOutstandingBalances = wrapAsync(async (req, res) => {
    const user = req.user;
    const { balanceType, sortBy, sortOrder, limit, page } = req.query;

    const options = {
        balanceType: balanceType || 'all',
        sortBy: sortBy || 'name',
        sortOrder: sortOrder || 'asc',
        limit: parseInt(limit) || 50,
        page: parseInt(page) || 1
    };

    const result = await CustomerPaymentServices.getCustomersWithOutstandingBalances(user?.organization?._id || user?.organization, options);

    sendResponse(res, result, 'Customers with outstanding balances retrieved successfully');
});

const makeCustomerPayment = wrapAsync(async (req, res) => {
    const user = req.user;
    const paymentData = cleanEmptyStrings(req.body);
    const { customerId, saleId, paymentAmount, paymentMethod, digitalTransactionId, paymentMethodDetails, media, notes, cashAmount: bodyCashAmount, digitalAmount: bodyDigitalAmount } = paymentData;

    if (!customerId || !saleId || !paymentAmount) {
        throw new ErrorHandler(400, 'Customer ID, Sale ID, and Payment Amount are required');
    }

    if (paymentAmount <= 0) {
        throw new ErrorHandler(400, 'Payment amount must be greater than 0');
    }

    const sale = await Sale.findOne({
        _id: saleId,
        customer: customerId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    });

    if (!sale) {
        throw new ErrorHandler(404, 'Sale not found or does not belong to the specified customer');
    }

    const orgId = user?.organization?._id || user?.organization;
    const existingPayment = await findCustomerPaymentLeanForSaleChain(saleId, orgId, null, {
        customer: customerId
    });

    const digitalPaymentMethods = ['bank_transfer', 'online_payment', 'digital'];
    const payAmt = Math.round(Number(paymentAmount));
    let cashPortion = bodyCashAmount !== undefined && bodyCashAmount !== null && !Number.isNaN(Number(bodyCashAmount)) ? Math.round(Number(bodyCashAmount)) : null;
    let digitalPortion = bodyDigitalAmount !== undefined && bodyDigitalAmount !== null && !Number.isNaN(Number(bodyDigitalAmount)) ? Math.round(Number(bodyDigitalAmount)) : null;

    if (cashPortion === null && digitalPortion === null) {
        if (paymentMethod === 'cash' || paymentMethod === 'cheque' || paymentMethod === 'credit') {
            cashPortion = payAmt;
            digitalPortion = 0;
        } else if (digitalPaymentMethods.includes(paymentMethod)) {
            cashPortion = 0;
            digitalPortion = payAmt;
        } else if (paymentMethod === 'mixed') {
            throw new ErrorHandler(400, 'For mixed payment, cashAmount and digitalAmount are required');
        } else {
            cashPortion = payAmt;
            digitalPortion = 0;
        }
    } else {
        if (cashPortion === null) cashPortion = payAmt - (digitalPortion || 0);
        if (digitalPortion === null) digitalPortion = payAmt - (cashPortion || 0);
    }

    if (cashPortion < 0 || digitalPortion < 0) {
        throw new ErrorHandler(400, 'Cash and digital amounts cannot be negative');
    }
    if (cashPortion + digitalPortion !== payAmt) {
        if (Math.abs(cashPortion + digitalPortion - payAmt) <= 1) {
            digitalPortion = payAmt - cashPortion;
        } else {
            throw new ErrorHandler(400, `Cash (${cashPortion}) + digital (${digitalPortion}) must equal payment (${payAmt})`);
        }
    }

    const digitalForRules = digitalPortion > 0 || digitalPaymentMethods.includes(paymentMethod);

    if (digitalForRules && digitalPaymentMethods.includes(paymentMethod) && !digitalTransactionId) {
        throw new ErrorHandler(400, 'Digital transaction ID is required for digital payment methods');
    }
    if (digitalPortion > 0 && paymentMethod === 'cash') {
        throw new ErrorHandler(400, 'Select a digital-capable payment method or use mixed when paying both cash and digital');
    }

    // Validate payment amount doesn't exceed remaining (use CustomerPayment if present, else sale totals)
    const grandRounded = Math.round(Number(sale.grandTotal) || 0);
    const salePaidRounded = Math.round(Number(sale.totalPaidAmount) || 0);
    const saleDerivedRemaining = Math.max(0, grandRounded - salePaidRounded);
    const existingPaymentRemaining = existingPayment ? Math.max(0, Math.round(Number(existingPayment.totalAmount) || 0) - Math.round(Number(existingPayment.paidAmount) || 0)) : 0;
    // Prefer the larger remaining between Sale and CustomerPayment to avoid false 0 rejections
    // when stale CustomerPayment documents lag behind Sale totals.
    const remainingAmount = Math.max(saleDerivedRemaining, existingPaymentRemaining);
    if (payAmt > remainingAmount) {
        throw new ErrorHandler(400, `Payment amount (${payAmt}) cannot exceed remaining amount (${remainingAmount})`);
    }

    // Detect transaction support (works with Atlas and regular replica sets)
    const { startTransactionSession } = require('../utils/transaction-detection');
    const { session, useTransactions } = await startTransactionSession();

    if (!useTransactions) {
        console.warn('Transactions not available. Running makeCustomerPayment without transactions.');
    } else {
        console.log('Make customer payment transaction started successfully');
    }

    try {
        const sess = useTransactions ? session : null;
        let customerPayment = await findCustomerPaymentDocumentForSaleChain(saleId, orgId, sess, {
            customer: customerId
        });

        if (!customerPayment) {
            const paid = salePaidRounded;
            const grand = grandRounded;
            const left = Math.max(0, grand - paid);
            const addedByUser = user?._id || user?.systemRole?.user;
            if (!addedByUser) {
                throw new ErrorHandler(500, 'Cannot create payment record: user is required');
            }
            let saleStatus = sale.paymentStatus || (paid <= 0 ? CONSTANT_ENUM.PAYMENT_STATUS.UNPAID : paid >= grand ? CONSTANT_ENUM.PAYMENT_STATUS.PAID : CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID);
            const allowedMethods = Object.values(CONSTANT_ENUM.PAYMENT_METHODS);
            let payMethod = sale.paymentMethod;
            if (!payMethod || !allowedMethods.includes(payMethod)) {
                payMethod = CONSTANT_ENUM.PAYMENT_METHODS.CASH;
            }
            customerPayment = new CustomerPayment({
                paymentStatus: saleStatus,
                customer: customerId,
                sale: saleId,
                totalAmount: grand,
                paidAmount: paid,
                amountLeft: left,
                credit: 0,
                paymentMethod: payMethod,
                transactionId: '',
                paymentMethodDetails: '',
                media: '',
                notes: 'Synced from sale (missing CustomerPayment document)',
                addedBy: addedByUser,
                organization: orgId,
                paymentCount: paid > 0 ? 1 : 0,
                installments: []
            });
            try {
                await customerPayment.save({ session: sess });
            } catch (err) {
                if (err && err.code === 11000) {
                    customerPayment = await findCustomerPaymentDocumentForSaleChain(saleId, orgId, sess, {
                        customer: customerId
                    });
                    if (!customerPayment) throw err;
                } else {
                    throw err;
                }
            }
        }

        // Keep CustomerPayment synced with Sale as source of truth before applying new installment.
        customerPayment.totalAmount = grandRounded;
        customerPayment.paidAmount = salePaidRounded;
        customerPayment.amountLeft = saleDerivedRemaining;

        if (payAmt > saleDerivedRemaining) {
            throw new ErrorHandler(400, `Payment amount (${payAmt}) cannot exceed remaining amount (${saleDerivedRemaining})`);
        }

        const newPaidAmount = customerPayment.paidAmount + payAmt;
        const newAmountLeft = customerPayment.totalAmount - newPaidAmount;

        let newPaymentStatus;
        if (newAmountLeft <= 0) {
            newPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
        } else {
            newPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
        }

        customerPayment.paidAmount = newPaidAmount;
        customerPayment.amountLeft = newAmountLeft;
        customerPayment.paymentStatus = newPaymentStatus;

        let parentPayMethod = paymentMethod;
        if (cashPortion > 0 && digitalPortion > 0) parentPayMethod = CONSTANT_ENUM.PAYMENT_METHODS.MIXED;
        else if (digitalPortion > 0) parentPayMethod = paymentMethod;

        customerPayment.paymentMethod = parentPayMethod || customerPayment.paymentMethod;
        customerPayment.transactionId = digitalTransactionId || customerPayment.transactionId;
        customerPayment.paymentMethodDetails = paymentMethodDetails || customerPayment.paymentMethodDetails;
        customerPayment.media = media || customerPayment.media;
        customerPayment.notes = notes || customerPayment.notes;
        customerPayment.paymentCount = customerPayment.paymentCount + 1;

        const installmentRow = {
            amount: payAmt,
            cashAmount: cashPortion,
            digitalAmount: digitalPortion,
            paymentMethod: parentPayMethod,
            digitalPaymentMethod: paymentMethodDetails || '',
            transactionId: digitalTransactionId || '',
            media: media || '',
            notes: notes || '',
            addedBy: user?._id || user?.systemRole?.user,
            createdAt: new Date()
        };
        customerPayment.installments = [...(customerPayment.installments || []), installmentRow];

        await customerPayment.save({ session: useTransactions ? session : null });

        sale.totalPaidAmount = newPaidAmount;
        sale.paymentStatus = newPaymentStatus;
        sale.lastPaymentDate = new Date();

        await sale.save({ session: useTransactions ? session : null });

        const customer = await Customer.findById(customerId).session(useTransactions ? session : null);
        if (customer) {
            console.log(`Payment processed: Customer ${customer.name}, Sale ${sale.customSaleId}, Amount paid: ${payAmt}, Remaining: ${newAmountLeft}`);

            // IMPORTANT: Update individual debt records for this sale
            const CustomerDebt = require('../models/customer-debt-model');
            const debtRecords = await CustomerDebt.find({
                sourceSale: saleId,
                customer: customerId,
                organization: user?.organization?._id || user?.organization,
                isDeleted: false,
                status: { $in: ['outstanding', 'partiallyPaid'] }
            }).session(useTransactions ? session : null);

            // Update each debt record with the payment
            for (const debtRecord of debtRecords) {
                const remainingDebt = debtRecord.remainingDebt || debtRecord.debtAmount;
                const paymentToApply = Math.min(payAmt, remainingDebt);

                if (paymentToApply > 0) {
                    debtRecord.remainingDebt = Math.max(0, remainingDebt - paymentToApply);
                    debtRecord.paidAmount = (debtRecord.paidAmount || 0) + paymentToApply;

                    // Update debt status
                    if (debtRecord.remainingDebt === 0) {
                        debtRecord.status = 'paid';
                    } else if (debtRecord.paidAmount > 0) {
                        debtRecord.status = 'partiallyPaid';
                    }

                    await debtRecord.save({ session: useTransactions ? session : null });
                    console.log(`Updated debt record ${debtRecord._id}: remaining=${debtRecord.remainingDebt}, paid=${debtRecord.paidAmount}, status=${debtRecord.status}`);
                }
            }

            // Update customer totalDebit to reflect paid amount
            // This reduces the customer's outstanding debt balance
            customer.totalDebit = Math.max(0, customer.totalDebit - payAmt);

            // Only create credit if customer overpaid (amountLeft becomes negative)
            if (newAmountLeft < 0) {
                const creditAmount = Math.abs(newAmountLeft);
                customer.totalCredit += creditAmount;
                console.log(`Credit created for customer ${customer.name}: ${creditAmount}`);
            }

            // Recalculate total balance
            customer.totalBalance = customer.totalCredit - customer.totalDebit;

            await customer.save({ session: useTransactions ? session : null });

            console.log(`Customer ${customer.name} updated: totalDebit=${customer.totalDebit}, totalCredit=${customer.totalCredit}, totalBalance=${customer.totalBalance}`);
        }

        if (useTransactions && session) {
            await session.commitTransaction();
        }

        // Send response outside of transaction block
        const responseData = {
            payment: {
                _id: customerPayment._id,
                paymentStatus: customerPayment.paymentStatus,
                totalAmount: customerPayment.totalAmount,
                paidAmount: customerPayment.paidAmount,
                amountLeft: customerPayment.amountLeft,
                paymentCount: customerPayment.paymentCount
            },
            sale: {
                _id: sale._id,
                customSaleId: sale.customSaleId,
                totalPaidAmount: newPaidAmount,
                paymentStatus: newPaymentStatus
            },
            summary: {
                paymentAmount: payAmt,
                paymentMethod: paymentMethod,
                digitalTransactionId: digitalTransactionId,
                remainingAmount: newAmountLeft
            }
        };

        sendResponse(res, responseData, 'Payment processed successfully');
    } catch (error) {
        if (useTransactions && session) {
            await session.abortTransaction();
        }
        throw error;
    } finally {
        if (session) {
            session.endSession();
        }
    }
});

const payCustomerOpeningBalance = wrapAsync(async (req, res) => {
    const user = req.user;
    const body = cleanEmptyStrings(req.body);
    const result = await OpeningBalanceSettlementServices.payCustomerOpeningBalance(user, body);
    sendResponse(res, result, 'Opening balance settlement recorded successfully');
});

const getPendingPayments = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;
    const { limit, page } = req.query;

    const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);

    const sales = await Sale.find({
        customer: customerId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false,
        $expr: { $gt: [{ $subtract: ['$grandTotal', { $ifNull: ['$totalPaidAmount', 0] }] }, 0] }
    })
        .populate('branch warehouse salesman customer')
        .skip(skip)
        .limit(parseInt(limit) || 50)
        .sort({ createdAt: -1 });

    const totalSales = await Sale.countDocuments({
        customer: customerId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false,
        $expr: { $gt: [{ $subtract: ['$grandTotal', { $ifNull: ['$totalPaidAmount', 0] }] }, 0] }
    });

    const salesWithPayments = await Promise.all(
        sales.map(async (sale) => {
            const customerPayment = await CustomerPayment.findOne({
                sale: sale._id,
                customer: customerId,
                organization: user?.organization?._id || user?.organization,
                isDeleted: false
            });

            const cust = sale.customer;
            const customerMini = cust && typeof cust === 'object' ? { _id: cust._id, name: cust.name, phone: cust.phone } : null;

            return {
                sale: {
                    _id: sale._id,
                    customSaleId: sale.customSaleId,
                    grandTotal: sale.grandTotal,
                    totalPaidAmount: sale.totalPaidAmount || 0,
                    remainingAmount: Math.max(0, sale.grandTotal - (sale.totalPaidAmount || 0)),
                    paymentStatus: sale.paymentStatus,
                    isParentSale: sale.isParentSale,
                    parentSale: sale.parentSale,
                    location: sale.branch || sale.warehouse,
                    locationType: sale.branch ? 'branch' : 'warehouse',
                    salesman: sale.salesman,
                    customer: customerMini,
                    createdAt: sale.createdAt,
                    lastPaymentDate: sale.lastPaymentDate,
                    dueDate: sale.dueDate,
                    isOverdue: sale.isOverdue,
                    otherCharges: sale.otherCharges || [],
                    subTotal: sale.subTotal,
                    gstAmount: sale.gstAmount
                },
                customerPayment: customerPayment
                    ? {
                          _id: customerPayment._id,
                          paymentStatus: customerPayment.paymentStatus,
                          totalAmount: customerPayment.totalAmount,
                          paidAmount: customerPayment.paidAmount,
                          amountLeft: customerPayment.amountLeft,
                          paymentCount: customerPayment.paymentCount,
                          paymentMethod: customerPayment.paymentMethod,
                          transactionId: customerPayment.transactionId,
                          media: customerPayment.media,
                          notes: customerPayment.notes,
                          createdAt: customerPayment.createdAt,
                          installments: customerPayment.installments || []
                      }
                    : null
            };
        })
    );

    const totalRemainingAmount = sales.reduce((sum, s) => sum + Math.max(0, s.grandTotal - (s.totalPaidAmount || 0)), 0);

    sendResponse(
        res,
        {
            sales: salesWithPayments,
            summary: {
                totalSales: sales.length,
                totalRemainingAmount,
                totalPendingSales: totalSales
            },
            pagination: {
                total: totalSales,
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 50,
                totalPages: Math.ceil(totalSales / (parseInt(limit) || 50))
            }
        },
        'Pending payments retrieved successfully'
    );
});

const getAvailableCredits = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;

    const customer = await Customer.findById(customerId);
    if (!customer) throw new ErrorHandler(404, 'Customer not found');

    // Find customer payment records where amountLeft < 0 (overpaid)
    const overpaidPayments = await CustomerPayment.find({
        customer: customerId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false,
        amountLeft: { $lt: 0 } // Only overpaid amounts create credits
    }).populate('sale');

    const credits = overpaidPayments.map((cp) => ({
        _id: cp._id,
        creditAmount: Math.abs(cp.amountLeft),
        remainingCredit: Math.abs(cp.amountLeft),
        appliedAmount: 0,
        status: 'available',
        notes: cp.notes || `Credit from Sale ${cp.sale?.customSaleId || 'N/A'}`,
        sale: {
            _id: cp.sale?._id,
            customSaleId: cp.sale?.customSaleId
        },
        return: null,
        createdAt: cp.createdAt
    }));

    const totalAvailableCredit = credits.reduce((sum, credit) => sum + credit.remainingCredit, 0);

    sendResponse(
        res,
        {
            credits: credits,
            summary: {
                totalCredits: credits.length,
                totalAvailableCredit: totalAvailableCredit
            }
        },
        'Available credits retrieved successfully'
    );
});

const applyCreditToSale = wrapAsync(async (req, res) => {
    const user = req.user;
    const { creditId, saleId, amountToApply } = req.body;

    if (!creditId || !saleId || !amountToApply || amountToApply <= 0) {
        throw new ErrorHandler(400, 'Credit ID, Sale ID, and valid amount are required');
    }

    const customer = await Customer.findById(creditId);
    if (!customer) throw new ErrorHandler(404, 'Customer not found');

    const sale = await Sale.findOne({
        _id: saleId,
        customer: creditId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    });

    if (!sale) {
        throw new ErrorHandler(404, 'Sale not found or does not belong to the customer');
    }

    if (amountToApply > customer.totalCredit) {
        throw new ErrorHandler(400, `Amount to apply (${amountToApply}) cannot exceed available credit (${customer.totalCredit})`);
    }

    const remainingAmount = sale.grandTotal - (sale.totalPaidAmount || 0);
    if (amountToApply > remainingAmount) {
        throw new ErrorHandler(400, `Amount to apply (${amountToApply}) cannot exceed remaining sale amount (${remainingAmount})`);
    }

    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        customer.totalCredit -= amountToApply;
        customer.totalDebit += amountToApply;
        customer.totalBalance = customer.totalCredit - customer.totalDebit;
        await customer.save({ session });

        sale.totalPaidAmount = (sale.totalPaidAmount || 0) + amountToApply;
        if (sale.totalPaidAmount >= sale.grandTotal) {
            sale.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
        } else {
            sale.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
        }
        sale.lastPaymentDate = new Date();
        await sale.save({ session });

        const customerPayment = await CustomerPayment.findOne({
            sale: saleId,
            customer: creditId,
            organization: user?.organization?._id || user?.organization,
            isDeleted: false
        }).session(session);

        if (customerPayment) {
            customerPayment.paidAmount = sale.totalPaidAmount;
            customerPayment.amountLeft = Math.max(0, customerPayment.totalAmount - customerPayment.paidAmount);
            customerPayment.paymentStatus = sale.paymentStatus;
            customerPayment.credit += amountToApply;
            customerPayment.paymentCount += 1;
            await customerPayment.save({ session });
        }

        await session.commitTransaction();

        sendResponse(
            res,
            {
                customer: {
                    _id: customer._id,
                    totalCredit: customer.totalCredit,
                    totalDebit: customer.totalDebit,
                    totalBalance: customer.totalBalance
                },
                sale: {
                    _id: sale._id,
                    customSaleId: sale.customSaleId,
                    totalPaidAmount: sale.totalPaidAmount,
                    paymentStatus: sale.paymentStatus
                },
                creditApplied: {
                    amount: amountToApply,
                    remainingCredit: customer.totalCredit
                }
            },
            'Credit applied successfully'
        );
    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
});

const getSaleItems = wrapAsync(async (req, res) => {
    const { id: saleId } = req.params;
    const user = req.user;

    const sale = await Sale.findOne({
        _id: saleId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    }).populate('customer', 'name phone');

    if (!sale) throw new ErrorHandler(404, 'Sale not found');

    const orgId = user?.organization?._id || user?.organization;
    const customerPayment = await findCustomerPaymentLeanForSaleChain(saleId, orgId, null);

    if (!customerPayment) {
        throw new ErrorHandler(404, 'Customer payment record not found for this sale');
    }

    const saleLinesWithPayments = sale.saleLines.map((saleLine, index) => {
        const totalPaidForSale = customerPayment.paidAmount;
        const remainingForSale = customerPayment.totalAmount - totalPaidForSale;
        const saleLineRemaining = (saleLine.total / sale.grandTotal) * remainingForSale;

        return {
            _id: saleLine._id,
            variant: saleLine.variant,
            quantity: saleLine.quantity,
            price: saleLine.price,
            discount: saleLine.discount,
            total: saleLine.total,
            stock: saleLine.stock,
            totalPaid: (saleLine.total / sale.grandTotal) * totalPaidForSale,
            remainingAmount: Math.max(0, saleLineRemaining),
            isFullyPaid: saleLineRemaining <= 0,
            lineNumber: index + 1
        };
    });

    sendResponse(
        res,
        {
            sale: {
                _id: sale._id,
                customSaleId: sale.customSaleId,
                customer: sale.customer,
                grandTotal: sale.grandTotal,
                totalPaidAmount: sale.totalPaidAmount || 0,
                remainingAmount: Math.max(0, sale.grandTotal - (sale.totalPaidAmount || 0)),
                paymentStatus: sale.paymentStatus,
                createdAt: sale.createdAt
            },
            customerPayment: {
                _id: customerPayment._id,
                paymentStatus: customerPayment.paymentStatus,
                totalAmount: customerPayment.totalAmount,
                paidAmount: customerPayment.paidAmount,
                amountLeft: customerPayment.amountLeft,
                paymentCount: customerPayment.paymentCount
            },
            saleLines: saleLinesWithPayments
        },
        'Sale items retrieved successfully'
    );
});

const getCustomerSales = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;
    const { status, limit, page } = req.query;

    const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);

    let query = {
        customer: customerId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    };

    if (status && status !== 'all') {
        query.paymentStatus = status;
    }

    const sales = await Sale.find(query)
        .populate('branch warehouse salesman')
        .skip(skip)
        .limit(parseInt(limit) || 50)
        .sort({ createdAt: -1 });

    const totalSales = await Sale.countDocuments(query);

    const orgId = user?.organization?._id || user?.organization;
    const salesWithPayments = await Promise.all(
        sales.map(async (sale) => {
            const customerPayment = await findCustomerPaymentLeanForSaleChain(sale._id, orgId, null);

            return {
                _id: sale._id,
                customSaleId: sale.customSaleId,
                grandTotal: sale.grandTotal,
                totalPaidAmount: sale.totalPaidAmount || 0,
                remainingAmount: Math.max(0, sale.grandTotal - (sale.totalPaidAmount || 0)),
                paymentStatus: sale.paymentStatus,
                location: sale.branch || sale.warehouse,
                locationType: sale.branch ? 'branch' : 'warehouse',
                salesman: sale.salesman,
                createdAt: sale.createdAt,
                lastPaymentDate: sale.lastPaymentDate,
                dueDate: sale.dueDate,
                isOverdue: sale.isOverdue,
                customerPayment: customerPayment
                    ? {
                          _id: customerPayment._id,
                          paymentStatus: customerPayment.paymentStatus,
                          totalAmount: customerPayment.totalAmount,
                          paidAmount: customerPayment.paidAmount,
                          amountLeft: customerPayment.amountLeft,
                          paymentCount: customerPayment.paymentCount
                      }
                    : null
            };
        })
    );

    sendResponse(
        res,
        {
            sales: salesWithPayments,
            summary: {
                totalSales: sales.length,
                totalAmount: sales.reduce((sum, s) => sum + s.grandTotal, 0),
                totalPaid: sales.reduce((sum, s) => sum + (s.totalPaidAmount || 0), 0),
                totalRemaining: sales.reduce((sum, s) => sum + Math.max(0, s.grandTotal - (s.totalPaidAmount || 0)), 0)
            },
            pagination: {
                total: totalSales,
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 50,
                totalPages: Math.ceil(totalSales / (parseInt(limit) || 50))
            }
        },
        'Customer sales retrieved successfully'
    );
});

const getCustomerPaymentDetails = wrapAsync(async (req, res) => {
    const { id: paymentId } = req.params;
    const user = req.user;

    const customerPayment = await CustomerPaymentServices.getCustomerPaymentById(paymentId);

    if (!customerPayment) {
        throw new ErrorHandler(404, 'Customer payment not found');
    }

    if (customerPayment.organization.toString() !== (user?.organization?._id || user?.organization).toString()) {
        throw new ErrorHandler(403, 'Unauthorized access to payment');
    }

    sendResponse(
        res,
        {
            payment: customerPayment
        },
        'Customer payment details retrieved successfully'
    );
});

const getCustomerPaymentBySale = wrapAsync(async (req, res) => {
    const { id: saleId } = req.params;
    const user = req.user;

    const payment = await CustomerPaymentServices.getCustomerPaymentBySale(saleId, user?.organization?._id || user?.organization);
    if (!payment) throw new ErrorHandler(404, 'Customer payment not found for this sale');

    sendResponse(res, { payment }, 'Customer payment by sale retrieved successfully');
});

module.exports = {
    getAllCustomersPaymentSummary,
    getCustomerPaymentSummary,
    getCustomerPaymentHistory,
    getCustomerStatementLedger,
    getCustomersWithOutstandingBalances,
    makeCustomerPayment,
    payCustomerOpeningBalance,
    getPendingPayments,
    getAvailableCredits,
    applyCreditToSale,
    getSaleItems,
    getCustomerSales,
    getCustomerPaymentDetails,
    getCustomerPaymentBySale
};
