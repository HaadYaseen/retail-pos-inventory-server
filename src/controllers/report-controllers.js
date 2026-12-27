const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const ReportServices = require('../services/report-services');
const { getCalendarDateRangeForTimeFrame } = require('../utils/getDateRangeForTimeFrame');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

const generateProfitLoss = wrapAsync(async (req, res) => {
    const { timeFrame, startDate, endDate, branch, warehouse, page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc' } = res.locals.jsonReq;

    // Get organization from authenticated user
    const organizationId = req?.user?.organization?._id || req?.user?.organization;
    if (!organizationId) {
        throw new ErrorHandler(400, 'Organization ID is required');
    }

    // Determine date range - either from timeFrame or custom dates
    let dateRange;
    if (timeFrame) {
        // Use calendar-aligned date range for reporting
        dateRange = getCalendarDateRangeForTimeFrame(timeFrame);
    } else if (startDate && endDate) {
        dateRange = {
            startDate: new Date(startDate),
            endDate: new Date(endDate)
        };
    } else {
        throw new ErrorHandler(400, 'Either timeFrame or startDate/endDate must be provided');
    }

    // Validate dates
    if (dateRange.startDate > dateRange.endDate) {
        throw new ErrorHandler(400, 'Start date must be before or equal to end date');
    }

    // Generate profit loss report
    const reportData = await ReportServices.generateProfitLossReport({
        dateRange,
        branchId: branch || null,
        warehouseId: warehouse || null,
        organizationId,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        sortBy,
        sortOrder
    });

    sendResponse(res, reportData, 'Profit & Loss report generated successfully');
});

const generateCashBook = wrapAsync(async (req, res) => {
    const { timeFrame = 'today', startDate, endDate, branch, warehouse } = res.locals.jsonReq;

    const organizationId = req?.user?.organization?._id || req?.user?.organization;
    if (!organizationId) {
        throw new ErrorHandler(400, 'Organization ID is required');
    }

    if (branch && warehouse) {
        throw new ErrorHandler(400, 'Please select only one location filter: branch or warehouse');
    }

    if (timeFrame === 'custom' && (!startDate || !endDate)) {
        throw new ErrorHandler(400, 'Custom range requires startDate and endDate');
    }

    const reportData = await ReportServices.generateCashBookReport({
        organizationId,
        timeFrame,
        startDate,
        endDate,
        branchId: branch || null,
        warehouseId: warehouse || null
    });

    sendResponse(res, reportData, 'Cash book report generated successfully');
});

const ReportController = {
    generateProfitLoss,
    generateCashBook
};

module.exports = ReportController;
