const { CustomerLedger, CustomerLedgerEntry, Payment } = require('../models/ledger-model');
const { SalePaymentAllocation } = require('../models/payment-allocation-model');
const Sale = require('../models/new-sales-model');
const Customer = require('../models/customer-model');
const mongoose = require('mongoose');

// =====================================================
// SALE PAYMENT ALLOCATION SERVICES
// =====================================================

// Process payment with automatic allocation to oldest unpaid sales
const processPaymentWithAllocation = async (paymentData) => {
    const session = await mongoose.startSession();
    
    try {
        return await session.withTransaction(async () => {
            // Create the payment first
            if (!paymentData.paymentNumber) {
                paymentData.paymentNumber = await generatePaymentNumber(paymentData.organization, session);
            }

            const payment = (await Payment.create([paymentData], { session }))[0];
            
            // Get customer ledger
            const ledger = await getOrCreateLedger(
                payment.customer,
                payment.organization,
                payment.addedBy,
                session
            );

            // Get unpaid/partially paid sales for this customer (FIFO - oldest first)
            const unpaidSales = await Sale.find({
                customer: payment.customer,
                organization: payment.organization,
                paymentStatus: { $in: ['unpaid', 'partial'] },
                isDeleted: false
            })
            .sort({ saleDate: 1, createdAt: 1 }) // Oldest first
            .session(session);

            // Allocate payment to sales
            const allocations = [];
            let remainingAmount = payment.amount;

            for (const sale of unpaidSales) {
                if (remainingAmount <= 0) break;

                const outstandingAmount = sale.outstandingAmount || (sale.grandTotal - sale.totalPaidAmount);
                const allocationAmount = Math.min(remainingAmount, outstandingAmount);

                if (allocationAmount > 0) {
                    // Create payment allocation record
                    const allocation = await createPaymentAllocation({
                        sale: sale._id,
                        payment: payment._id,
                        customer: payment.customer,
                        allocatedAmount: allocationAmount,
                        addedBy: payment.addedBy,
                        organization: payment.organization
                    }, session);

                    // Update sale payment status
                    await updateSalePaymentStatus(sale._id, allocationAmount, payment.paymentDate, session);

                    allocations.push(allocation);
                    remainingAmount -= allocationAmount;
                }
            }

            // Create ledger entry
            const ledgerEntryData = {
                ledger: ledger._id,
                customer: payment.customer,
                transactionType: 'payment',
                transactionDate: payment.paymentDate,
                referenceType: 'Payment',
                referenceId: payment._id,
                referenceNumber: payment.paymentNumber,
                debitAmount: 0,
                creditAmount: payment.amount,
                balanceAfter: Math.max(0, ledger.totalOutstandingAmount - payment.amount),
                description: `Payment ${payment.paymentNumber}`,
                notes: payment.notes,
                addedBy: payment.addedBy,
                organization: payment.organization
            };

            const ledgerEntry = (await CustomerLedgerEntry.create([ledgerEntryData], { session }))[0];

            // Update payment allocation status
            await updatePaymentAllocationStatus(payment._id, session);

            // Update customer ledger totals
            await updateCustomerLedgerTotals(ledger, payment.amount, 'payment', session);

            return {
                payment,
                ledger,
                ledgerEntry,
                allocations,
                unallocatedAmount: remainingAmount
            };
        });
    } finally {
        await session.endSession();
    }
};

// Make payment for specific sale
const makePaymentForSale = async (saleId, paymentData) => {
    const session = await mongoose.startSession();
    
    try {
        return await session.withTransaction(async () => {
            // Get sale details
            const sale = await Sale.findOne({
                _id: saleId,
                organization: paymentData.organization,
                isDeleted: false
            }).session(session);

            if (!sale) {
                throw new Error('Sale not found');
            }

            // Verify payment amount doesn't exceed outstanding
            const outstandingAmount = sale.outstandingAmount || (sale.grandTotal - sale.totalPaidAmount);
            if (paymentData.amount > outstandingAmount) {
                throw new Error(`Payment amount (${paymentData.amount}) exceeds outstanding amount (${outstandingAmount})`);
            }

            // Create payment
            if (!paymentData.paymentNumber) {
                paymentData.paymentNumber = await generatePaymentNumber(paymentData.organization, session);
            }

            const payment = (await Payment.create([paymentData], { session }))[0];

            // Create payment allocation for this specific sale
            const allocation = await createPaymentAllocation({
                sale: sale._id,
                payment: payment._id,
                customer: sale.customer,
                allocatedAmount: paymentData.amount,
                allocationType: 'manual', // User specified this sale
                addedBy: paymentData.addedBy,
                organization: paymentData.organization
            }, session);

            // Update sale payment status
            await updateSalePaymentStatus(sale._id, paymentData.amount, payment.paymentDate, session);

            // Get customer ledger
            const ledger = await getOrCreateLedger(
                sale.customer,
                paymentData.organization,
                paymentData.addedBy,
                session
            );

            // Create ledger entry
            const ledgerEntryData = {
                ledger: ledger._id,
                customer: sale.customer,
                transactionType: 'payment',
                transactionDate: payment.paymentDate,
                referenceType: 'Payment',
                referenceId: payment._id,
                referenceNumber: payment.paymentNumber,
                debitAmount: 0,
                creditAmount: paymentData.amount,
                balanceAfter: Math.max(0, ledger.totalOutstandingAmount - paymentData.amount),
                description: `Payment ${payment.paymentNumber} for Sale ${sale.customSaleId}`,
                notes: `Specific payment for sale ${sale.customSaleId}`,
                paymentAllocation: allocation._id,
                addedBy: paymentData.addedBy,
                organization: paymentData.organization
            };

            const ledgerEntry = (await CustomerLedgerEntry.create([ledgerEntryData], { session }))[0];

            // Update payment allocation status
            await updatePaymentAllocationStatus(payment._id, session);

            // Update customer ledger totals
            await updateCustomerLedgerTotals(ledger, paymentData.amount, 'payment', session);

            return {
                payment,
                allocation,
                sale: await Sale.findById(sale._id).session(session), // Get updated sale
                ledger,
                ledgerEntry
            };
        });
    } finally {
        await session.endSession();
    }
};

// Create payment allocation record
const createPaymentAllocation = async (allocationData, session) => {
    const allocation = (await SalePaymentAllocation.create([allocationData], { session }))[0];
    return allocation;
};

// Update sale payment status after allocation
const updateSalePaymentStatus = async (saleId, paymentAmount, paymentDate, session) => {
    const sale = await Sale.findById(saleId).session(session);
    if (!sale) throw new Error('Sale not found for payment update');

    // Update totals
    sale.totalPaidAmount = (sale.totalPaidAmount || 0) + paymentAmount;
    sale.outstandingAmount = sale.grandTotal - sale.totalPaidAmount;
    sale.paymentCount = (sale.paymentCount || 0) + 1;
    sale.lastPaymentDate = paymentDate;

    // Update payment status
    if (sale.outstandingAmount <= 0) {
        sale.paymentStatus = 'paid';
        sale.isOverdue = false;
    } else if (sale.totalPaidAmount > 0) {
        sale.paymentStatus = 'partial';
    }

    await sale.save({ session });
    return sale;
};

// Update payment allocation status
const updatePaymentAllocationStatus = async (paymentId, session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) return;

    // Calculate total allocated amount
    const allocations = await SalePaymentAllocation.find({
        payment: paymentId,
        isDeleted: false
    }).session(session);

    const totalAllocated = allocations.reduce((sum, allocation) => sum + allocation.allocatedAmount, 0);
    
    payment.totalAllocatedAmount = totalAllocated;
    payment.unallocatedAmount = payment.amount - totalAllocated;
    payment.allocationCount = allocations.length;

    // Set allocation status
    if (totalAllocated === 0) {
        payment.allocationStatus = 'unallocated';
    } else if (totalAllocated >= payment.amount) {
        payment.allocationStatus = 'fully_allocated';
    } else {
        payment.allocationStatus = 'partial';
    }

    await payment.save({ session });
    return payment;
};

// Update customer ledger totals
const updateCustomerLedgerTotals = async (ledger, amount, type, session) => {
    if (type === 'payment') {
        ledger.totalPaidAmount += amount;
        ledger.totalOutstandingAmount = Math.max(0, ledger.totalOutstandingAmount - amount);
        ledger.totalPaymentCount += 1;
    } else if (type === 'sale') {
        ledger.totalSalesAmount += amount;
        ledger.totalOutstandingAmount += amount;
    }

    // Update credit usage
    ledger.creditUsed = ledger.totalOutstandingAmount;
    ledger.creditAvailable = Math.max(0, ledger.creditLimit - ledger.creditUsed);

    // Update account status
    ledger.accountStatus = calculateAccountStatus(ledger);

    await ledger.save({ session });
    return ledger;
};

// Get sale payment history
const getSalePaymentHistory = async (saleId, organizationId) => {
    const sale = await Sale.findOne({
        _id: saleId,
        organization: organizationId,
        isDeleted: false
    });

    if (!sale) throw new Error('Sale not found');

    // Get all payment allocations for this sale
    const allocations = await SalePaymentAllocation.find({
        sale: saleId,
        organization: organizationId,
        isDeleted: false
    })
    .populate('payment', 'paymentNumber amount paymentDate paymentMethod')
    .populate('addedBy', 'name')
    .sort({ allocationDate: -1 });

    // Calculate summary
    const totalPaid = allocations.reduce((sum, allocation) => sum + allocation.allocatedAmount, 0);
    const outstanding = sale.grandTotal - totalPaid;

    return {
        sale: {
            _id: sale._id,
            customSaleId: sale.customSaleId,
            saleDate: sale.saleDate,
            grandTotal: sale.grandTotal,
            totalPaidAmount: totalPaid,
            outstandingAmount: outstanding,
            paymentStatus: sale.paymentStatus,
            paymentCount: allocations.length,
            lastPaymentDate: sale.lastPaymentDate,
            dueDate: sale.dueDate,
            isOverdue: sale.isOverdue
        },
        paymentHistory: allocations,
        summary: {
            totalPaid,
            outstanding,
            paymentCount: allocations.length
        }
    };
};

// Get customer sales with payment status
const getCustomerSalesWithPayments = async (customerId, organizationId, options = {}) => {
    const {
        paymentStatus, // 'unpaid', 'partial', 'paid', 'overdue'
        startDate,
        endDate,
        sortBy = 'saleDate',
        sortOrder = -1,
        limit = 50,
        skip = 0
    } = options;

    const query = {
        customer: customerId,
        organization: organizationId,
        isDeleted: false,
        isParentSale: true  // Only get parent sales to avoid duplicates from updates
    };

    if (paymentStatus) {
        if (paymentStatus === 'overdue') {
            query.isOverdue = true;
        } else {
            query.paymentStatus = paymentStatus;
        }
    }

    if (startDate || endDate) {
        query.saleDate = {};
        if (startDate) query.saleDate.$gte = new Date(startDate);
        if (endDate) query.saleDate.$lte = new Date(endDate);
    }

    const parentSales = await Sale.find(query)
        .populate('customer', 'name phone')
        .populate('salesman', 'name')
        .sort({ [sortBy]: sortOrder })
        .limit(limit)
        .skip(skip);

    const totalCount = await Sale.countDocuments(query);

    // For each parent sale, get the most recent child sale to get current state
    const currentSales = await Promise.all(parentSales.map(async (parentSale) => {
        const latestChildSale = await Sale.findOne({
            parentSale: parentSale._id,
            organization: parentSale.organization
        })
        .populate('customer', 'name phone')
        .populate('salesman', 'name')
        .sort({ createdAt: -1 });
        
        return latestChildSale || parentSale;
    }));

    // Get payment allocations for each current sale
    const salesWithPayments = await Promise.all(
        currentSales.map(async (sale) => {
            const allocations = await SalePaymentAllocation.find({
                sale: sale._id,
                isDeleted: false
            })
            .populate('payment', 'paymentNumber amount paymentDate paymentMethod')
            .sort({ allocationDate: -1 });

            return {
                ...sale.toObject(),
                paymentAllocations: allocations,
                paymentSummary: {
                    totalPaid: allocations.reduce((sum, allocation) => sum + allocation.allocatedAmount, 0),
                    paymentCount: allocations.length,
                    lastPaymentDate: allocations.length > 0 ? allocations[0].allocationDate : null
                }
            };
        })
    );

    return {
        sales: salesWithPayments,
        totalCount,
        summary: calculateSalesSummary(salesWithPayments)
    };
};

// Calculate summary for multiple sales
const calculateSalesSummary = (sales) => {
    return sales.reduce((summary, sale) => {
        summary.totalSales += sale.grandTotal;
        summary.totalPaid += sale.totalPaidAmount || 0;
        summary.totalOutstanding += sale.outstandingAmount || (sale.grandTotal - (sale.totalPaidAmount || 0));
        summary.saleCount += 1;
        
        if (sale.paymentStatus === 'paid') summary.paidCount += 1;
        else if (sale.paymentStatus === 'partial') summary.partialCount += 1;
        else if (sale.paymentStatus === 'unpaid') summary.unpaidCount += 1;
        
        if (sale.isOverdue) summary.overdueCount += 1;
        
        return summary;
    }, {
        totalSales: 0,
        totalPaid: 0,
        totalOutstanding: 0,
        saleCount: 0,
        paidCount: 0,
        partialCount: 0,
        unpaidCount: 0,
        overdueCount: 0
    });
};

// Reallocate payment to different sales
const reallocatePayment = async (paymentId, newAllocations, updatedBy, organizationId) => {
    const session = await mongoose.startSession();
    
    try {
        return await session.withTransaction(async () => {
            // Get payment
            const payment = await Payment.findOne({
                _id: paymentId,
                organization: organizationId,
                isDeleted: false
            }).session(session);

            if (!payment) throw new Error('Payment not found');

            // Remove existing allocations
            const existingAllocations = await SalePaymentAllocation.find({
                payment: paymentId,
                isDeleted: false
            }).session(session);

            // Reverse the payment amounts from sales
            for (const allocation of existingAllocations) {
                await reverseSalePayment(allocation.sale, allocation.allocatedAmount, session);
                
                // Soft delete allocation
                allocation.isDeleted = true;
                allocation.deletedAt = new Date();
                allocation.deletedBy = updatedBy;
                await allocation.save({ session });
            }

            // Validate new allocations total doesn't exceed payment amount
            const totalNewAllocations = newAllocations.reduce((sum, alloc) => sum + alloc.amount, 0);
            if (totalNewAllocations > payment.amount) {
                throw new Error('Total allocations exceed payment amount');
            }

            // Create new allocations
            const newAllocationRecords = [];
            for (const newAlloc of newAllocations) {
                const allocation = await createPaymentAllocation({
                    sale: newAlloc.saleId,
                    payment: paymentId,
                    customer: payment.customer,
                    allocatedAmount: newAlloc.amount,
                    allocationType: 'manual',
                    notes: `Reallocated by ${updatedBy}`,
                    addedBy: updatedBy,
                    organization: organizationId
                }, session);

                await updateSalePaymentStatus(newAlloc.saleId, newAlloc.amount, payment.paymentDate, session);
                newAllocationRecords.push(allocation);
            }

            // Update payment allocation status
            await updatePaymentAllocationStatus(paymentId, session);

            return {
                payment,
                removedAllocations: existingAllocations.length,
                newAllocations: newAllocationRecords
            };
        });
    } finally {
        await session.endSession();
    }
};

// Reverse sale payment (when removing allocation)
const reverseSalePayment = async (saleId, amount, session) => {
    const sale = await Sale.findById(saleId).session(session);
    if (!sale) return;

    sale.totalPaidAmount = Math.max(0, (sale.totalPaidAmount || 0) - amount);
    sale.outstandingAmount = sale.grandTotal - sale.totalPaidAmount;
    sale.paymentCount = Math.max(0, (sale.paymentCount || 0) - 1);

    // Update payment status
    if (sale.totalPaidAmount === 0) {
        sale.paymentStatus = 'unpaid';
    } else if (sale.outstandingAmount > 0) {
        sale.paymentStatus = 'partial';
    } else {
        sale.paymentStatus = 'paid';
    }

    await sale.save({ session });
};

// Helper functions (reuse from previous services)
const getOrCreateLedger = async (customerId, organizationId, userId, session = null) => {
    // Implementation from previous service
};

const calculateAccountStatus = (ledger) => {
    // Implementation from previous service
};

const generatePaymentNumber = async (orgId, session = null) => {
    // Implementation from previous service
};

module.exports = {
    processPaymentWithAllocation,
    makePaymentForSale,
    getSalePaymentHistory,
    getCustomerSalesWithPayments,
    reallocatePayment,
    createPaymentAllocation,
    updateSalePaymentStatus,
    calculateSalesSummary
};