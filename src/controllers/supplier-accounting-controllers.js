const { ErrorHandler } = require('../utils/error-handler');
const SupplierAccountingServices = require('../services/supplier-accounting-services');
const { wrapAsync } = require('../utils/wrapAsync');

const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ status: true, data, message });
};

/**
 * Get accounting-standard ledger for a specific supplier
 */
const getSupplierAccountingLedger = wrapAsync(async (req, res) => {
    const { id: supplierId } = req.params;
    const user = req.user;

    if (!supplierId) throw new ErrorHandler(400, 'Supplier ID is required');

    const result = await SupplierAccountingServices.getSupplierAccountingLedger(
        supplierId,
        user?.organization?._id || user?.organization
    );

    sendResponse(res, result, 'Supplier accounting ledger retrieved successfully');
});

/**
 * Get all suppliers with accounting-standard ledger summaries
 */
const getAllSuppliersAccountingLedger = wrapAsync(async (req, res) => {
    const user = req.user;
    const { search, status, limit, page } = req.query;

    const options = {
        search: search || '',
        status: status || 'all',
        limit: parseInt(limit) || 50,
        page: parseInt(page) || 1
    };

    const result = await SupplierAccountingServices.getAllSuppliersAccountingLedger(
        user?.organization?._id || user?.organization,
        options
    );

    sendResponse(res, result, 'Suppliers accounting ledgers retrieved successfully');
});

/**
 * Get purchases accounting data with inventory cost basis
 */
const getPurchasesAccountingData = wrapAsync(async (req, res) => {
    const user = req.user;
    const { startDate, endDate, supplierId, limit, page, paymentStatus } = req.query;

    const options = {
        startDate: startDate || null,
        endDate: endDate || null,
        supplierId: supplierId || null,
        limit: parseInt(limit, 10) || 50,
        page: parseInt(page, 10) || 1,
        paymentStatus: paymentStatus || 'all'
    };

    const result = await SupplierAccountingServices.getPurchasesAccountingData(
        user?.organization?._id || user?.organization,
        options
    );

    sendResponse(res, result, 'Purchases accounting data retrieved successfully');
});

/**
 * Get inventory accounting summary with acquisition costs and returns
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

    const result = await SupplierAccountingServices.getInventoryAccountingSummary(
        user?.organization?._id || user?.organization,
        options
    );

    sendResponse(res, result, 'Inventory accounting summary retrieved successfully');
});

/**
 * Get accounts payable aging report
 */
const getAccountsPayableAging = wrapAsync(async (req, res) => {
    const user = req.user;
    const { asOfDate } = req.query;

    const options = {
        asOfDate: asOfDate || null
    };

    const result = await SupplierAccountingServices.getAccountsPayableAging(
        user?.organization?._id || user?.organization,
        options
    );

    sendResponse(res, result, 'Accounts payable aging report retrieved successfully');
});

/**
 * Get double-entry journal entries for a specific purchase
 */
const getPurchaseJournalEntries = wrapAsync(async (req, res) => {
    const { id: purchaseId } = req.params;
    const user = req.user;

    if (!purchaseId) throw new ErrorHandler(400, 'Purchase ID is required');

    const result = await SupplierAccountingServices.getPurchaseJournalEntries(
        purchaseId,
        user?.organization?._id || user?.organization
    );

    sendResponse(res, result, 'Purchase journal entries retrieved successfully');
});

module.exports = {
    getSupplierAccountingLedger,
    getAllSuppliersAccountingLedger,
    getPurchasesAccountingData,
    getInventoryAccountingSummary,
    getAccountsPayableAging,
    getPurchaseJournalEntries
};

