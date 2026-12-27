const { cleanEmptyStrings } = require('../utils/common');
const { ErrorHandler } = require('../utils/error-handler');
const SupplierPaymentService = require('../services/supplier-payment-services');
const OpeningBalanceSettlementServices = require('../services/opening-balance-settlement-services');
const InventoryPayment = require('../models/inventory-payment-model');
const Purchase = require('../models/purchase-model');
const AppliedCredit = require('../models/applied-credit-model');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const { sendResponse } = require('../utils/utils');
const { wrapAsync } = require('../utils/wrapAsync');

/**
 * Get all suppliers with their payment summaries
 */
const getAllSuppliersPaymentSummary = wrapAsync(async (req, res) => {
    const user = req.user;
    const { search, status, balanceType, sortBy, sortOrder, limit, page } = req.query;

    const result = await SupplierPaymentService.getAllSuppliersPaymentSummary(
        user?.organization?._id || user?.organization,
        { 
            search, 
            status, 
            balanceType,
            sortBy,
            sortOrder,
            limit: parseInt(limit) || 50, 
            page: parseInt(page) || 1 
        }
    );

    if (!result.success) {
        throw new ErrorHandler(500, result.error);
    }

    sendResponse(res, result, 'Suppliers payment summary retrieved successfully');
});

/**
 * Get payment summary for a specific supplier
 */
const getSupplierPaymentSummary = wrapAsync(async (req, res) => {
    const { id: supplierId } = req.params;
    if (!supplierId) {
       throw new ErrorHandler(400, 'params is empty');
    }
    const user = req.user;

    const result = await SupplierPaymentService.getSupplierPaymentSummary(
        supplierId,
        user?.organization?._id || user?.organization
    );

    if (!result.success) {
        throw new ErrorHandler(500, result.error);
    }

    sendResponse(res, result, 'Supplier payment summary retrieved successfully');
});

/**
 * Get detailed payment history for a supplier
 */
const getSupplierPaymentHistory = wrapAsync(async (req, res) => {
    const { id: supplierId } = req.params;
    const user = req.user;
    const { startDate, endDate, type, limit, page } = req.query;

    const result = await SupplierPaymentService.getSupplierPaymentHistory(
        supplierId,
        user?.organization?._id || user?.organization,
        { startDate, endDate, type, limit: parseInt(limit) || 100, page: parseInt(page) || 1 }
    );

    if (!result.success) {
        throw new ErrorHandler(500, result.error);
    }

    sendResponse(res, result, 'Supplier payment history retrieved successfully');
});

const getSupplierStatementLedger = wrapAsync(async (req, res) => {
    const { id: supplierId } = req.params;
    const user = req.user;
    const { from, to, startDate, endDate, types } = req.query;

    const result = await SupplierPaymentService.getSupplierStatementLedger(
        supplierId,
        user?.organization?._id || user?.organization,
        { from, to, startDate, endDate, types }
    );

    sendResponse(res, result, 'Supplier statement ledger retrieved successfully');
});

/**
 * Get suppliers with outstanding balances
 */
const getSuppliersWithOutstandingBalances = wrapAsync(async (req, res) => {
    const user = req.user;
    const { balanceType, sortBy, sortOrder, limit, page } = req.query;

    const result = await SupplierPaymentService.getSuppliersWithOutstandingBalances(
        user?.organization?._id || user?.organization,
        { 
            balanceType: balanceType || 'all', 
            sortBy: sortBy || 'name',
            sortOrder: sortOrder || 'asc',
            limit: parseInt(limit) || 50, 
            page: parseInt(page) || 1 
        }
    );

    if (!result.success) {
        throw new ErrorHandler(500, result.error);
    }

    sendResponse(res, result, 'Suppliers with outstanding balances retrieved successfully');
});

/**
 * Make a payment to supplier (installment payment)
 */
const makeSupplierPayment = wrapAsync(async (req, res) => {
    const user = req.user;
    const paymentData = cleanEmptyStrings(req.body);
    const { 
        supplierId, 
        purchaseId, 
        paymentMode, 
        selectedItems, 
        paymentAmount,
        paymentMethod, 
        digitalTransactionId, 
        cashAmount: bodyCashAmount,
        digitalAmount: bodyDigitalAmount,
        paymentMethodDetails,
        media, 
        notes 
    } = paymentData;

    // Validate required fields
    if (!supplierId || !purchaseId) {
        throw new ErrorHandler(400, 'Supplier ID and Purchase ID are required');
    }

    // Get the purchase to validate
    const purchase = await Purchase.findOne({
        _id: purchaseId,
        supplier: supplierId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    });

    if (!purchase) {
        throw new ErrorHandler(404, 'Purchase not found or does not belong to the specified supplier');
    }

    // Get all stocks for this purchase
    const Stock = require('../models/stock-model');
    const stocks = await Stock.find({
        purchase: purchaseId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    });

    if (stocks.length === 0) {
        throw new ErrorHandler(404, 'No items found for this purchase');
    }

    // Simple validation for paymentAmount
    if (paymentAmount <= 0) {
        throw new ErrorHandler(400, 'Payment amount must be greater than 0');
    }

    if (paymentAmount > purchase.remainingAmount) {
        throw new ErrorHandler(400, `Payment amount (${paymentAmount}) cannot exceed remaining amount (${purchase.remainingAmount})`);
    }

    let totalPaymentAmount = Number(paymentAmount);
    const digitalPaymentMethods = [
        CONSTANT_ENUM.PAYMENT_METHODS.BANK_TRANSFER,
        CONSTANT_ENUM.PAYMENT_METHODS.ONLINE_PAYMENT,
        CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL
    ];
    const roundAmount = (n) => Math.round((Number(n) || 0) * 100) / 100;
    let cashPortion =
        bodyCashAmount !== undefined && bodyCashAmount !== null && !Number.isNaN(Number(bodyCashAmount))
            ? roundAmount(bodyCashAmount)
            : null;
    let digitalPortion =
        bodyDigitalAmount !== undefined && bodyDigitalAmount !== null && !Number.isNaN(Number(bodyDigitalAmount))
            ? roundAmount(bodyDigitalAmount)
            : null;

    if (cashPortion === null && digitalPortion === null) {
        if (
            paymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.CASH ||
            paymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.CHEQUE ||
            paymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.CREDIT
        ) {
            cashPortion = totalPaymentAmount;
            digitalPortion = 0;
        } else if (digitalPaymentMethods.includes(paymentMethod)) {
            cashPortion = 0;
            digitalPortion = totalPaymentAmount;
        } else if (paymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.MIXED) {
            throw new ErrorHandler(400, 'For mixed payment, cashAmount and digitalAmount are required');
        } else {
            cashPortion = totalPaymentAmount;
            digitalPortion = 0;
        }
    } else {
        if (cashPortion === null) cashPortion = roundAmount(totalPaymentAmount - (digitalPortion || 0));
        if (digitalPortion === null) digitalPortion = roundAmount(totalPaymentAmount - (cashPortion || 0));
    }

    if (cashPortion < 0 || digitalPortion < 0) {
        throw new ErrorHandler(400, 'Cash and digital amounts cannot be negative');
    }
    if (Math.abs(roundAmount(cashPortion + digitalPortion - totalPaymentAmount)) > 0.01) {
        throw new ErrorHandler(
            400,
            `Cash (${cashPortion}) + digital (${digitalPortion}) must equal payment (${totalPaymentAmount})`
        );
    }
    if (digitalPortion > 0 && digitalPaymentMethods.includes(paymentMethod) && !digitalTransactionId) {
        throw new ErrorHandler(400, 'Digital transaction ID is required for digital payment methods');
    }

    // Handle different modes for payment distribution
    let paymentDistribution = [];

    if (paymentMode === 'manual' && selectedItems && selectedItems.length > 0) {
        // Manual mode: Hybrid approach - individual full payment + system distribution for remaining
        // Sort selected items by remaining amount (ascending) to pay minimum remaining first
        const Stock = require('../models/stock-model');
        const InventoryPayment = require('../models/inventory-payment-model');
        
        const itemsWithRemaining = await Promise.all(selectedItems.map(async (selectedItem) => {
            const stock = await Stock.findById(selectedItem.stockId).lean();
            if (!stock) return null;
            
            // Calculate current remaining for this stock
            const existingPayments = await InventoryPayment.find({
                stock: stock._id,
                organization: user?.organization?._id || user?.organization,
                isDeleted: false
            });
            
            const totalPaidForStock = existingPayments.reduce((sum, payment) => sum + payment.paidAmount, 0);
            const remainingForStock = Math.max(0, stock.price - totalPaidForStock);
            
            return {
                stock,
                maxAllowedAmount: Math.min(selectedItem.amount, remainingForStock),
                remainingAmount: remainingForStock,
                selectedAmount: selectedItem.amount
            };
        }));

        // Filter out null values and sort by remaining amount (ascending)
        const validItems = itemsWithRemaining.filter(item => item !== null)
            .sort((a, b) => a.remainingAmount - b.remainingAmount);

        let remainingPayment = paymentAmount;
        const distribution = [];
        const fullyPaidItems = []; // Items that will be completely paid and removed

        // First pass: Check which items can be fully paid (individual payment logic)
        for (const item of validItems) {
            if (remainingPayment <= 0) break;
            
            if (remainingPayment >= item.remainingAmount) {
                // Can fully pay this item - remove from future dropdown
                distribution.push({
                    stock: item.stock,
                    amount: item.remainingAmount,
                    originalSelectedAmount: item.selectedAmount,
                    remainingAmount: item.remainingAmount,
                    fullyPaid: true // Mark as fully paid for tracking
                });
                fullyPaidItems.push(item.stock._id.toString());
                remainingPayment -= item.remainingAmount;
            } else {
                // Cannot fully pay - break here, remaining payment will be distributed by system
                break;
            }
        }

        // Second pass: If there's remaining payment, use system distribution for items that couldn't be fully paid
        if (remainingPayment > 0) {
            // Get items that couldn't be fully paid
            const partiallyPayableItems = validItems.filter(item => 
                !fullyPaidItems.includes(item.stock._id.toString())
            );

            for (const item of partiallyPayableItems) {
                if (remainingPayment <= 0) break;
                
                const amountToPayForThisItem = Math.min(
                    remainingPayment,
                    item.maxAllowedAmount
                );
                
                if (amountToPayForThisItem > 0) {
                    distribution.push({
                        stock: item.stock,
                        amount: amountToPayForThisItem,
                        originalSelectedAmount: item.selectedAmount,
                        remainingAmount: item.remainingAmount,
                        fullyPaid: false // Mark as partially paid
                    });
                    remainingPayment -= amountToPayForThisItem;
                }
            }
        }

        console.log('Payment distribution:', distribution);
        console.log('Fully paid items (will be removed from dropdown):', fullyPaidItems);
        paymentDistribution = distribution;
    } else {
        // System mode: Simple purchase-level payment
        totalPaymentAmount = paymentAmount;
    }

    // Apply credits if using credit payment method
    let creditApplicationResult = null;
    let finalCreditAmount = 0;
    
    if (paymentMethod === 'credit') {
        try {
            // Get available credits for this supplier in FIFO order
            const availableCredits = await AppliedCredit.find({
                supplier: supplierId,
                organization: user?.organization?._id || user?.organization,
                status: { $in: ['available', 'partiallyApplied'] },
                isDeleted: false
            }).sort({ createdAt: 1 });

            const totalAvailableCredits = availableCredits.reduce((sum, credit) => sum + credit.remainingCredit, 0);
            
            if (totalAvailableCredits > 0) {
                const appliedCredits = [];
                let totalApplied = 0;
                let remainingCreditToApply = Math.min(totalAvailableCredits, totalPaymentAmount);

                // Apply credits in FIFO order
                for (const credit of availableCredits) {
                    if (remainingCreditToApply <= 0) break;
                    
                    const availableAmount = credit.remainingCredit;
                    const amountToApply = Math.min(remainingCreditToApply, availableAmount);
                    
                    if (amountToApply > 0) {
                        // Update the credit document
                        credit.appliedAmount += amountToApply;
                        credit.remainingCredit = credit.creditAmount - credit.appliedAmount;
                        credit.appliedToPurchase = purchaseId;
                        
                        if (credit.remainingCredit === 0) {
                            credit.status = 'applied';
                        } else {
                            credit.status = 'partiallyApplied';
                        }
                        
                        await credit.save();
                        
                        appliedCredits.push({
                            creditId: credit._id,
                            amountApplied: amountToApply,
                            originalCreditAmount: credit.creditAmount,
                            remainingCredit: credit.remainingCredit,
                            status: credit.status,
                            createdAt: credit.createdAt
                        });
                        
                        totalApplied += amountToApply;
                        remainingCreditToApply -= amountToApply;
                    }
                }

                finalCreditAmount = totalApplied;
                
                creditApplicationResult = {
                    success: true,
                    totalApplied,
                    appliedCredits,
                    message: `Successfully applied ${totalApplied} in credits`
                };
            } else {
                throw new ErrorHandler(400, 'No available credits for credit payment');
            }
        } catch (creditError) {
            console.error('Error applying credits:', creditError);
            creditApplicationResult = {
                success: false,
                error: creditError.message,
                message: 'Failed to apply credits to payment'
            };
            throw new ErrorHandler(400, creditError.message);
        }
    }

    // Create payment records based on mode
    const createdPayments = [];

    if (paymentMode === 'manual' && paymentDistribution.length > 0) {
        // Manual mode: Create individual payment records for each distributed amount
        const InventoryPayment = require('../models/inventory-payment-model');
        
        for (const item of paymentDistribution) {
            // Calculate the next payment number for this specific stock
            const nextPaymentNumber = await InventoryPayment.countDocuments({
                purchase: purchaseId,
                stock: item.stock._id,
                organization: user?.organization?._id || user?.organization,
                isDeleted: false
            }) + 1;

            const itemCashSplit = roundAmount(totalPaymentAmount > 0 ? (item.amount * (cashPortion / totalPaymentAmount)) : 0);
            const itemDigitalSplit = roundAmount(totalPaymentAmount > 0 ? (item.amount * (digitalPortion / totalPaymentAmount)) : 0);

            // Create inventory payment record
            const payment = new InventoryPayment({
                type: 'payment',
                purchase: purchaseId,
                supplier: supplierId,
                stock: item.stock._id,
                quantity: item.stock.quantity,
                price: item.stock.price,
                totalAmount: item.amount,
                paidAmount: item.amount,
                paymentNumber: nextPaymentNumber,
                paymentMethod:
                    itemCashSplit > 0 && itemDigitalSplit > 0
                        ? CONSTANT_ENUM.PAYMENT_METHODS.MIXED
                        : (paymentMethod || CONSTANT_ENUM.PAYMENT_METHODS.CASH),
                cashAmount: itemCashSplit,
                digitalAmount: itemDigitalSplit,
                digitalTransactionId: digitalTransactionId || '',
                paymentMethodDetails: paymentMethodDetails || '',
                media: media || '',
                notes: notes || `Manual payment installment #${nextPaymentNumber} - Amount: ${item.amount}`,
                appliedCredits: creditApplicationResult?.appliedCredits?.map(c => c.creditId) || [],
                addedBy: user._id,
                organization: user?.organization?._id || user?.organization
            });

            await payment.save();
            createdPayments.push(payment);
        }
    } else {
        // System mode: Create simple purchase-level payment record
        const InventoryPayment = require('../models/inventory-payment-model');
        
        // Calculate the next payment number for this purchase
        const nextPaymentNumber = await InventoryPayment.countDocuments({
            purchase: purchaseId,
            organization: user?.organization?._id || user?.organization,
            isDeleted: false
        }) + 1;

        // Create simple payment record
        const payment = new InventoryPayment({
            type: 'payment',
            purchase: purchaseId,
            supplier: supplierId,
            stock: null, // No specific stock, just a general purchase payment
            quantity: 0,
            price: 0,
            totalAmount: totalPaymentAmount,
            paidAmount: totalPaymentAmount,
            paymentNumber: nextPaymentNumber,
            paymentMethod:
                cashPortion > 0 && digitalPortion > 0
                    ? CONSTANT_ENUM.PAYMENT_METHODS.MIXED
                    : (paymentMethod || CONSTANT_ENUM.PAYMENT_METHODS.CASH),
            cashAmount: cashPortion,
            digitalAmount: digitalPortion,
            digitalTransactionId: digitalTransactionId || '',
            paymentMethodDetails: paymentMethodDetails || '',
            media: media || '',
            notes: notes || `Supplier payment installment #${nextPaymentNumber} - Amount: ${totalPaymentAmount}`,
            appliedCredits: creditApplicationResult?.appliedCredits?.map(c => c.creditId) || [],
            addedBy: user._id,
            organization: user?.organization?._id || user?.organization
        });

        await payment.save();
        createdPayments.push(payment);
    }

    // Update purchase totals
    purchase.paidAmount += totalPaymentAmount;
    // Ensure remainingAmount never goes below 0
    purchase.remainingAmount = Math.max(0, purchase.remainingAmount - totalPaymentAmount);

    // Update payment status
    if (purchase.remainingAmount <= 0) {
        purchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
    } else if (purchase.paidAmount > 0) {
        purchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
    }

    await purchase.save();

    sendResponse(res, {
        payments: createdPayments.map(payment => ({
            _id: payment._id,
            paymentNumber: payment.paymentNumber,
            stockId: payment.stock,
            amount: payment.paidAmount,
            paymentMethod: payment.paymentMethod,
            createdAt: payment.createdAt
        })),
        purchase: {
            _id: purchase._id,
            referenceNumber: purchase.referenceNumber,
            totalAmount: purchase.totalAmount,
            paidAmount: purchase.paidAmount,
            remainingAmount: purchase.remainingAmount,
            paymentStatus: purchase.paymentStatus
        },
        creditApplication: creditApplicationResult,
        summary: {
            totalPaymentAmount,
            creditAmount: finalCreditAmount,
            cashAmount: cashPortion,
            digitalAmount: digitalPortion,
            paymentMode,
            paymentMethod,
            fullyPaidItems: paymentDistribution.filter(item => item.fullyPaid).map(item => ({
                stockId: item.stock._id,
                paidAmount: item.amount,
                productName: item.stock.barcode?.product?.name || 'Unknown Product'
            }))
        }
    }, 'Payment processed successfully');
});

const paySupplierOpeningBalance = wrapAsync(async (req, res) => {
    const user = req.user;
    const body = cleanEmptyStrings(req.body);
    const result = await OpeningBalanceSettlementServices.paySupplierOpeningBalance(user, body);
    sendResponse(res, result, 'Supplier opening balance settlement recorded successfully');
});

/**
 * Get pending payments for a supplier
 */
const getPendingPayments = wrapAsync(async (req, res) => {
    const { id: supplierId } = req.params;
    const user = req.user;
    const { limit, page } = req.query;

    const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);

    // Get purchases with remaining amounts (regardless of status)
    const purchases = await Purchase.find({
        supplier: supplierId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false,
        remainingAmount: { $gt: 0 }
    })
    .populate('warehouse branch')
    .skip(skip)
    .limit(parseInt(limit) || 50)
    .sort({ paymentDueDate: 1, createdAt: 1 });

    const totalPurchases = await Purchase.countDocuments({
        supplier: supplierId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false,
        remainingAmount: { $gt: 0 }
    });

    // Get payment history for each purchase
    const purchasesWithPayments = await Promise.all(
        purchases.map(async (purchase) => {
            const payments = await InventoryPayment.find({
                purchase: purchase._id,
                organization: user?.organization?._id || user?.organization,
                isDeleted: false,
                type: 'payment'
            })
            .populate('appliedCredits')
            .sort({ createdAt: 1 });

            return {
                purchase: {
                    _id: purchase._id,
                    referenceNumber: purchase.referenceNumber,
                    totalAmount: purchase.totalAmount,
                    paidAmount: purchase.paidAmount,
                    remainingAmount: purchase.remainingAmount,
                    paymentStatus: purchase.paymentStatus,
                    paymentMethod: purchase.paymentMethod,
                    paymentDueDate: purchase.paymentDueDate,
                    location: purchase.warehouse || purchase.branch,
                    locationType: purchase.warehouse ? 'warehouse' : 'branch',
                    createdAt: purchase.createdAt,
                    notes: purchase.notes
                },
                payments: payments.map(p => ({
                    _id: p._id,
                    paymentNumber: p.paymentNumber,
                    paidAmount: p.paidAmount,
                    paymentMethod: p.paymentMethod,
                    digitalTransactionId: p.digitalTransactionId,
                    notes: p.notes,
                    createdAt: p.createdAt,
                    appliedCredits: p.appliedCredits
                }))
            };
        })
    );

    const totalRemainingAmount = purchases.reduce((sum, p) => sum + p.remainingAmount, 0);

    sendResponse(res, {
        purchases: purchasesWithPayments,
        summary: {
            totalPurchases: purchases.length,
            totalRemainingAmount,
            totalPendingPurchases: totalPurchases
        },
        pagination: {
            total: totalPurchases,
            page: parseInt(page) || 1,
            limit: parseInt(limit) || 50,
            totalPages: Math.ceil(totalPurchases / (parseInt(limit) || 50))
        }
    }, 'Pending payments retrieved successfully');
});

/**
 * Get available credits for a supplier
 */
const getAvailableCredits = wrapAsync(async (req, res) => {
    const { id: supplierId } = req.params;
    const user = req.user;

    const credits = await AppliedCredit.find({
        supplier: supplierId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false,
        status: { $in: ['available', 'partiallyApplied'] }
    })
    .populate('purchase', 'referenceNumber')
    .populate('return', 'returnPrice returnDate')
    .sort({ createdAt: -1 });

    const totalAvailableCredit = credits.reduce((sum, credit) => sum + credit.remainingCredit, 0);

    sendResponse(res, {
        credits: credits.map(credit => ({
            _id: credit._id,
            creditAmount: credit.creditAmount,
            remainingCredit: credit.remainingCredit,
            appliedAmount: credit.appliedAmount,
            status: credit.status,
            notes: credit.notes,
            purchase: credit.purchase ? {
                _id: credit.purchase._id,
                referenceNumber: credit.purchase.referenceNumber
            } : null,
            return: credit.return ? {
                _id: credit.return._id,
                returnPrice: credit.return.returnPrice,
                returnDate: credit.return.returnDate
            } : null,
            createdAt: credit.createdAt
        })),
        summary: {
            totalCredits: credits.length,
            totalAvailableCredit
        }
    }, 'Available credits retrieved successfully');
});

/**
 * Apply credit to a purchase
 */
const applyCreditToPurchase = wrapAsync(async (req, res) => {
    const user = req.user;
    const { creditId, purchaseId, amountToApply } = req.body;

    if (!creditId || !purchaseId || !amountToApply || amountToApply <= 0) {
        throw new ErrorHandler(400, 'Credit ID, Purchase ID, and valid amount are required');
    }

    // Get the credit
    const credit = await AppliedCredit.findOne({
        _id: creditId,
        supplier: { $exists: true },
        organization: user?.organization?._id || user?.organization,
        isDeleted: false,
        status: { $in: ['available', 'partiallyApplied'] }
    });

    if (!credit) {
        throw new ErrorHandler(404, 'Credit not found or not available');
    }

    // Get the purchase (regardless of status)
    const purchase = await Purchase.findOne({
        _id: purchaseId,
        supplier: credit.supplier,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    });

    if (!purchase) {
        throw new ErrorHandler(404, 'Purchase not found or does not belong to the credit supplier');
    }

    // Validate amount
    if (amountToApply > credit.remainingCredit) {
        throw new ErrorHandler(400, `Amount to apply (${amountToApply}) cannot exceed available credit (${credit.remainingCredit})`);
    }

    if (amountToApply > purchase.remainingAmount) {
        throw new ErrorHandler(400, `Amount to apply (${amountToApply}) cannot exceed remaining purchase amount (${purchase.remainingAmount})`);
    }

    // Apply the credit
    await credit.applyToPurchase(purchaseId, amountToApply);

    // Update purchase
    purchase.paidAmount += amountToApply;
    // Ensure remainingAmount never goes below 0
    purchase.remainingAmount = Math.max(0, purchase.remainingAmount - amountToApply);

    if (purchase.remainingAmount <= 0) {
        purchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
    } else {
        purchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
    }

    await purchase.save();

    // Create a payment record for the credit application
    // Note: For credit applications, we don't have a specific stock, so we use a generic approach
    const nextPaymentNumber = await InventoryPayment.countDocuments({
        purchase: purchaseId,
        organization: user?.organization?._id || user?.organization,
        type: 'payment'
    }) + 1;

    const payment = new InventoryPayment({
        type: 'payment',
        purchase: purchaseId,
        supplier: credit.supplier,
        stock: null, // Credit applications don't have specific stock
        quantity: 0,
        price: 0,
        totalAmount: amountToApply,
        paidAmount: amountToApply,
        paymentNumber: nextPaymentNumber,
        paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CREDIT,
        notes: `Credit applied: ${credit.notes}`,
        appliedCredits: [credit._id],
        addedBy: user._id,
        organization: user?.organization?._id || user?.organization
    });

    await payment.save();

    // Update credit with payment reference
    credit.paymentTransaction = payment._id;
    await credit.save();

    sendResponse(res, {
        credit: {
            _id: credit._id,
            remainingCredit: credit.remainingCredit,
            appliedAmount: credit.appliedAmount,
            status: credit.status
        },
        purchase: {
            _id: purchase._id,
            referenceNumber: purchase.referenceNumber,
            remainingAmount: purchase.remainingAmount,
            paymentStatus: purchase.paymentStatus
        },
        payment: {
            _id: payment._id,
            paymentNumber: payment.paymentNumber,
            paidAmount: payment.paidAmount
        }
    }, 'Credit applied successfully');
});

/**
 * Get items (stocks) for a specific purchase
 */
const getPurchaseItems = wrapAsync(async (req, res) => {
    const { id: purchaseId } = req.params;
    const user = req.user;

    // Validate purchase exists and belongs to user's organization
    const purchase = await Purchase.findOne({
        _id: purchaseId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    }).populate('supplier', 'name');

    if (!purchase) {
        throw new ErrorHandler(404, 'Purchase not found');
    }

    // Get all stocks for this purchase
    const Stock = require('../models/stock-model');
    const Barcode = require('../models/barcode-model');
    const Product = require('../models/product-model');
    const Variant = require('../models/variant-model');

    const stocks = await Stock.find({
        purchase: purchaseId,
        organization: user?.organization?._id || user?.organization,
        isDeleted: false
    }).sort({ createdAt: 1 }).lean();

    // Manual populate barcode, product, and variant data for each stock
    const stocksWithDetails = await Promise.all(stocks.map(async (stock) => {
        // Populate barcode
        const barcode = await Barcode.findById(stock.barcode);
        let productName = 'Unknown Product';
        let variantName = 'Default Variant';
        let barcodeNumber = 'N/A';

        if (barcode) {
            barcodeNumber = barcode.barcodeNumber || 'N/A';
            
            if (barcode.variant) {
                // Get variant and its product
                const variant = await Variant.findById(barcode.variant);
                if (variant) {
                    variantName = variant.name || 'Default Variant';
                    
                    // Get the product associated with this variant
                    const product = await Product.findById(variant.product);
                    if (product) {
                        productName = product.name || 'Unknown Product';
                    }
                }
            } else if (barcode.product) {
                // Get standalone product
                const product = await Product.findById(barcode.product);
                if (product) {
                    productName = product.name || 'Unknown Product';
                }
            }
        }

        return {
            ...stock,
            barcode: barcode,
            productName: productName,
            variantName: variantName,
            barcodeNumber: barcodeNumber
        };
    }));    // Get individual payment history for each stock and calculate real remaining amounts
    const InventoryPayment = require('../models/inventory-payment-model');
    
    // Since payments are made at purchase level (not individual stock level),
    // distribute the remaining amount proportionally among stocks
    const totalStockValue = stocksWithDetails.reduce((sum, stock) => sum + stock.price, 0);
    const remainingFactor = purchase.remainingAmount / totalStockValue;

    const stocksWithPayments = stocksWithDetails.map((stock) => {
        // Calculate remaining amount based on proportional distribution
        const proportionalRemaining = stock.price * remainingFactor;
        const totalPaidForStock = stock.price - proportionalRemaining;

        return {
            _id: stock._id,
            barcode: stock.barcode,
            productName: stock.productName,
            variantName: stock.variantName,
            barcodeNumber: stock.barcodeNumber,
            quantity: stock.quantity,
            price: stock.price,
            pricePerUnit: stock.pricePerUnit,
            totalPaid: totalPaidForStock,
            remainingAmount: proportionalRemaining,
            isFullyPaid: proportionalRemaining <= 0.01, // Use small epsilon for comparison
            locationType: stock.locationType,
            location: stock.location,
            purchaseDate: stock.purchaseDate,
            payments: [] // Empty since we're not tracking individual stock payments currently
        };
    });

    sendResponse(res, {
        purchase: {
            _id: purchase._id,
            referenceNumber: purchase.referenceNumber,
            supplier: purchase.supplier,
            totalAmount: purchase.totalAmount,
            paidAmount: purchase.paidAmount,
            remainingAmount: purchase.remainingAmount,
            paymentStatus: purchase.paymentStatus,
            createdAt: purchase.createdAt
        },
        items: stocksWithPayments
    }, 'Purchase items retrieved successfully');
});

module.exports = {
    getAllSuppliersPaymentSummary,
    getSupplierPaymentSummary,
    getSupplierPaymentHistory,
    getSupplierStatementLedger,
    getSuppliersWithOutstandingBalances,
    makeSupplierPayment,
    paySupplierOpeningBalance,
    getPendingPayments,
    getAvailableCredits,
    applyCreditToPurchase,
    getPurchaseItems
};
