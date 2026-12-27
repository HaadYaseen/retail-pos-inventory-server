const CustomerCredit = require('../models/customer-credit-model');
const CustomerDebt = require('../models/customer-debt-model');
const Customer = require('../models/customer-model');
const Sale = require('../models/new-sales-model');
const CustomerPayment = require('../models/customer-payment-model');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

// Get customer credits
const getCustomerCredits = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;
    const organization = user?.organization?._id || user?.organization;
    
    const credits = await CustomerCredit.find({
        customer: customerId,
        organization: organization,
        isDeleted: false
    })
    .populate('sourceSale', 'customSaleId grandTotal createdAt')
    .populate('appliedToSale', 'customSaleId grandTotal createdAt')
    .populate('addedBy', 'name')
    .sort({ createdAt: -1 });
    
    sendResponse(res, { credits }, 'Customer credits retrieved successfully');
});

// Get customer debts
const getCustomerDebts = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;
    const organization = user?.organization?._id || user?.organization;
    
    const debts = await CustomerDebt.find({
        customer: customerId,
        organization: organization,
        isDeleted: false
    })
    .populate('sourceSale', 'customSaleId grandTotal createdAt')
    .populate('sourcePayment', 'paidAmount paymentMethod createdAt')
    .populate('addedBy', 'name')
    .sort({ createdAt: -1 });
    
    sendResponse(res, { debts }, 'Customer debts retrieved successfully');
});

// Apply credit to specific sale
const applyCreditToSale = wrapAsync(async (req, res) => {
    const { creditId, saleId, amountToApply } = req.body;
    const user = req.user;
    const organization = user?.organization?._id || user?.organization;
    
    const credit = await CustomerCredit.findById(creditId);
    if (!credit) throw new ErrorHandler(404, 'Credit not found');
    
    const sale = await Sale.findById(saleId);
    if (!sale) throw new ErrorHandler(404, 'Sale not found');
    
    const remainingAmount = sale.grandTotal - (sale.totalPaidAmount || 0);
    if (amountToApply > remainingAmount) {
        throw new ErrorHandler(400, 'Amount exceeds remaining sale amount');
    }
    
    if (amountToApply > credit.remainingCredit) {
        throw new ErrorHandler(400, 'Amount exceeds available credit');
    }
    
    // Apply credit
    await credit.applyToSale(saleId, amountToApply);
    
    // Update customer totals
    const customer = await Customer.findById(credit.customer);
    await customer.updateFinancialSummary();
    
    sendResponse(res, { credit, sale }, 'Credit applied successfully');
});

// Pay debt
const payDebt = wrapAsync(async (req, res) => {
    const { debtId, amountToPay, paymentMethod, transactionId, notes } = req.body;
    const user = req.user;
    const organization = user?.organization?._id || user?.organization;
    
    const debt = await CustomerDebt.findById(debtId);
    if (!debt) throw new ErrorHandler(404, 'Debt not found');
    
    const totalDebt = debt.getTotalDebt();
    if (amountToPay > totalDebt) {
        throw new ErrorHandler(400, 'Payment amount exceeds total debt');
    }
    
    // Pay debt
    await debt.payDebt(amountToPay);
    
    // Create customer payment record for debt payment
    const customerPayment = new CustomerPayment({
        paymentStatus: debt.status === 'paid' ? 'paid' : 'partially_paid',
        customer: debt.customer,
        sale: debt.sourceSale,
        totalAmount: totalDebt,
        paidAmount: amountToPay,
        amountLeft: debt.getTotalDebt(),
        credit: 0,
        paymentMethod: paymentMethod || 'cash',
        transactionId: transactionId || '',
        notes: notes || `Debt payment for Sale ${debt.sourceSale.customSaleId}`,
        addedBy: user._id,
        organization: organization,
        paymentCount: 1
    });
    
    await customerPayment.save();
    
    // Update customer totals
    const customer = await Customer.findById(debt.customer);
    await customer.updateFinancialSummary();
    
    sendResponse(res, { debt, customerPayment }, 'Debt payment processed successfully');
});

// Get all customers with credit summary
const getCustomersWithCredits = wrapAsync(async (req, res) => {
    const user = req.user;
    const organization = user?.organization?._id || user?.organization;
    const { page = 1, limit = 10, status = 'all' } = req.query;
    
    const skip = (page - 1) * limit;
    
    let query = {
        organization: organization,
        isDeleted: false
    };
    
    // Filter by credit status
    if (status === 'has_credits') {
        query.totalAvailableCredit = { $gt: 0 };
    } else if (status === 'has_debts') {
        query.totalOutstandingDebt = { $gt: 0 };
    }
    
    const customers = await Customer.find(query)
        .populate('user', 'name phoneNumber')
        .sort({ totalAvailableCredit: -1, totalOutstandingDebt: -1 })
        .skip(skip)
        .limit(parseInt(limit));
    
    const total = await Customer.countDocuments(query);
    
    sendResponse(res, { 
        customers, 
        pagination: { 
            page: parseInt(page), 
            limit: parseInt(limit), 
            total, 
            pages: Math.ceil(total / limit) 
        } 
    }, 'Customers with credit summary retrieved successfully');
});

// Get all customers with debt summary
const getCustomersWithDebts = wrapAsync(async (req, res) => {
    const user = req.user;
    const organization = user?.organization?._id || user?.organization;
    const { page = 1, limit = 10, status = 'all' } = req.query;
    
    const skip = (page - 1) * limit;
    
    let query = {
        organization: organization,
        isDeleted: false
    };
    
    // Filter by debt status
    if (status === 'outstanding') {
        query.totalOutstandingDebt = { $gt: 0 };
    }
    
    const customers = await Customer.find(query)
        .populate('user', 'name phoneNumber')
        .sort({ totalOutstandingDebt: -1 })
        .skip(skip)
        .limit(parseInt(limit));
    
    const total = await Customer.countDocuments(query);
    
    sendResponse(res, { 
        customers, 
        pagination: { 
            page: parseInt(page), 
            limit: parseInt(limit), 
            total, 
            pages: Math.ceil(total / limit) 
        } 
    }, 'Customers with debt summary retrieved successfully');
});

// Get credit and debt summary for dashboard
const getCreditDebtSummary = wrapAsync(async (req, res) => {
    const user = req.user;
    const organization = user?.organization?._id || user?.organization;
    
    // Get total credits
    const totalCredits = await CustomerCredit.aggregate([
        { $match: { organization: organization, isDeleted: false } },
        { $group: { _id: null, total: { $sum: '$creditAmount' } } }
    ]);
    
    // Get total available credits
    const totalAvailableCredits = await CustomerCredit.aggregate([
        { $match: { organization: organization, isDeleted: false, status: 'available' } },
        { $group: { _id: null, total: { $sum: '$remainingCredit' } } }
    ]);
    
    // Get total debts
    const totalDebts = await CustomerDebt.aggregate([
        { $match: { organization: organization, isDeleted: false } },
        { $group: { _id: null, total: { $sum: '$debtAmount' } } }
    ]);
    
    // Get total outstanding debts
    const totalOutstandingDebts = await CustomerDebt.aggregate([
        { $match: { organization: organization, isDeleted: false, status: { $ne: 'paid' } } },
        { $group: { _id: null, total: { $sum: '$remainingDebt' } } }
    ]);
    
    // Get overdue debts
    const overdueDebts = await CustomerDebt.find({
        organization: organization,
        isDeleted: false,
        status: { $ne: 'paid' }
    }).countDocuments();
    
    // Get customers with credits
    const customersWithCredits = await Customer.countDocuments({
        organization: organization,
        isDeleted: false,
        totalAvailableCredit: { $gt: 0 }
    });
    
    // Get customers with debts
    const customersWithDebts = await Customer.countDocuments({
        organization: organization,
        isDeleted: false,
        totalOutstandingDebt: { $gt: 0 }
    });
    
    const summary = {
        totalCredits: totalCredits[0]?.total || 0,
        totalAvailableCredits: totalAvailableCredits[0]?.total || 0,
        totalDebts: totalDebts[0]?.total || 0,
        totalOutstandingDebts: totalOutstandingDebts[0]?.total || 0,
        overdueDebts,
        customersWithCredits,
        customersWithDebts,
        netBalance: (totalAvailableCredits[0]?.total || 0) - (totalOutstandingDebts[0]?.total || 0)
    };
    
    sendResponse(res, { summary }, 'Credit and debt summary retrieved successfully');
});

// Delete credit (soft delete)
const deleteCredit = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    
    const credit = await CustomerCredit.findById(id);
    if (!credit) throw new ErrorHandler(404, 'Credit not found');
    
    if (credit.status === 'applied') {
        throw new ErrorHandler(400, 'Cannot delete applied credit');
    }
    
    credit.isDeleted = true;
    credit.deletedAt = new Date();
    credit.deletedBy = user._id;
    await credit.save();
    
    // Update customer totals
    const customer = await Customer.findById(credit.customer);
    await customer.updateFinancialSummary();
    
    sendResponse(res, { credit }, 'Credit deleted successfully');
});

// Delete debt (soft delete)
const deleteDebt = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    
    const debt = await CustomerDebt.findById(id);
    if (!debt) throw new ErrorHandler(404, 'Debt not found');
    
    if (debt.status === 'paid') {
        throw new ErrorHandler(400, 'Cannot delete paid debt');
    }
    
    debt.isDeleted = true;
    debt.deletedAt = new Date();
    debt.deletedBy = user._id;
    await debt.save();
    
    // Update customer totals
    const customer = await Customer.findById(debt.customer);
    await customer.updateFinancialSummary();
    
    sendResponse(res, { debt }, 'Debt deleted successfully');
});

module.exports = {
    getCustomerCredits,
    getCustomerDebts,
    applyCreditToSale,
    payDebt,
    getCustomersWithCredits,
    getCustomersWithDebts,
    getCreditDebtSummary,
    deleteCredit,
    deleteDebt
};
