const { ErrorHandler } = require('../utils/error-handler');
const CustomerAccountingServices = require('../services/customer-accounting-services');
const { wrapAsync } = require('../utils/wrapAsync');

const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ status: true, data, message });
};

/**
 * Get accounting-standard ledger for a specific customer
 */
const getCustomerAccountingLedger = wrapAsync(async (req, res) => {
    const { id: customerId } = req.params;
    const user = req.user;

    if (!customerId) throw new ErrorHandler(400, 'Customer ID is required');

    const result = await CustomerAccountingServices.getCustomerAccountingLedger(
        customerId,
        user?.organization?._id || user?.organization
    );

    sendResponse(res, result, 'Customer accounting ledger retrieved successfully');
});

/**
 * Get all customers with accounting-standard ledger summaries
 */
const getAllCustomersAccountingLedger = wrapAsync(async (req, res) => {
    const user = req.user;
    const { search, status, limit, page } = req.query;

    const options = {
        search: search || '',
        status: status || 'all',
        limit: parseInt(limit) || 50,
        page: parseInt(page) || 1
    };

    const result = await CustomerAccountingServices.getAllCustomersAccountingLedger(
        user?.organization?._id || user?.organization,
        options
    );

    sendResponse(res, result, 'Customers accounting ledgers retrieved successfully');
});

/**
 * Get sales accounting data with COGS and inventory impact
 */
const getSalesAccountingData = wrapAsync(async (req, res) => {
    const user = req.user;
    const { startDate, endDate, customerId, limit, page, paymentStatus } = req.query;

    const options = {
        startDate: startDate || null,
        endDate: endDate || null,
        customerId: customerId || null,
        limit: parseInt(limit, 10) || 50,
        page: parseInt(page, 10) || 1,
        paymentStatus: paymentStatus || 'all'
    };

    const result = await CustomerAccountingServices.getSalesAccountingData(
        user?.organization?._id || user?.organization,
        options
    );

    sendResponse(res, result, 'Sales accounting data retrieved successfully');
});

/**
 * Get inventory accounting summary with COGS and turnover
 */
const getInventoryAccountingSummary = wrapAsync(async (req, res) => {
    const user = req.user;
    const { startDate, endDate, locationType, locationId } = req.query;

    const options = {
        startDate: startDate || null,
        endDate: endDate || null,
        locationType: locationType || null,
        locationId: locationId || null
    };

    const result = await CustomerAccountingServices.getInventoryAccountingSummary(
        user?.organization?._id || user?.organization,
        options
    );

    sendResponse(res, result, 'Inventory accounting summary retrieved successfully');
});

/**
 * Get accounts receivable aging report
 */
const getAccountsReceivableAging = wrapAsync(async (req, res) => {
    const user = req.user;
    const { asOfDate } = req.query;

    const options = {
        asOfDate: asOfDate || null
    };

    const result = await CustomerAccountingServices.getAccountsReceivableAging(
        user?.organization?._id || user?.organization,
        options
    );

    sendResponse(res, result, 'Accounts receivable aging report retrieved successfully');
});

/**
 * Get double-entry journal entries for a specific sale
 */
const getSaleJournalEntries = wrapAsync(async (req, res) => {
    const { id: saleId } = req.params;
    const user = req.user;

    if (!saleId) throw new ErrorHandler(400, 'Sale ID is required');

    const result = await CustomerAccountingServices.getSaleJournalEntries(
        saleId,
        user?.organization?._id || user?.organization
    );

    sendResponse(res, result, 'Sale journal entries retrieved successfully');
});

module.exports = {
    getCustomerAccountingLedger,
    getAllCustomersAccountingLedger,
    getSalesAccountingData,
    getInventoryAccountingSummary,
    getAccountsReceivableAging,
    getSaleJournalEntries
};

