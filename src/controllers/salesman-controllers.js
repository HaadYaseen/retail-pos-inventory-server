const SalesmanServices = require('../services/salesman-services.js');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

const getAllSalesmen = wrapAsync(async (req, res) => {
    const salesmen = await SalesmanServices.getAllSalesmen({ organization: req?.user?.organization?._id || req?.user?.organization });
    sendResponse(res, salesmen);
});

const getSalesmanPerformance = wrapAsync(async (req, res) => {
    const filters = {
        timeFrame: req.query.timeFrame || 'weekly',
        branchId: req.query.branchId,
        warehouseId: req.query.warehouseId,
        revenueRange: req.query.revenueRange || 'all',
        salesRange: req.query.salesRange || 'all',
        search: req.query.search || '',
        organization: req?.user?.organization?._id || req?.user?.organization
    };

    const performance = await SalesmanServices.getSalesmanPerformance(filters);
    sendResponse(res, { performance });
});

const getSalesmanById = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const salesman = await SalesmanServices.getSalesmanById(id, { organization: req?.user?.organization?._id || req?.user?.organization });
    
    if (!salesman) {
        throw new ErrorHandler(404, 'Salesman not found');
    }
    
    sendResponse(res, salesman);
});

const createSalesman = wrapAsync(async (req, res) => {
    const salesmanData = res.locals.jsonReq;
    const salesman = await SalesmanServices.createSalesman(salesmanData, { organization: req?.user?.organization?._id || req?.user?.organization });
    sendResponse(res, salesman, 'Salesman created successfully');
});

const updateSalesman = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const updateData = res.locals.jsonReq;
    
    const salesman = await SalesmanServices.updateSalesman(id, updateData, { organization: req?.user?.organization?._id || req?.user?.organization });
    
    if (!salesman) {
        throw new ErrorHandler(404, 'Salesman not found');
    }
    
    sendResponse(res, salesman, 'Salesman updated successfully');
});

const deleteSalesman = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const salesman = await SalesmanServices.deleteSalesman(id, { organization: req?.user?.organization?._id || req?.user?.organization });
    
    if (!salesman) {
        throw new ErrorHandler(404, 'Salesman not found');
    }
    
    sendResponse(res, null, 'Salesman deleted successfully');
});

module.exports = {
    getAllSalesmen,
    getSalesmanPerformance,
    getSalesmanById,
    createSalesman,
    updateSalesman,
    deleteSalesman
}; 