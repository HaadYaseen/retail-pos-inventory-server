const WarehouseServices = require('../services/warehouse-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

// Add a new warehouse
const createWarehouse = wrapAsync(async (req, res) => {
    const { name, location, contact } = res.locals.jsonReq;
    const user = req.user;
    const warehouse = await WarehouseServices.createWarehouse({
        name,
        location,
        contact,
        addedBy: user._id,
        organization: user.organization
    });

    sendResponse(res, warehouse, 'Warehouse added successfully');
});

// Update a warehouse
const updateWarehouse = wrapAsync(async (req, res) => {
    const { name, location, contact } = res.locals.jsonReq;
    const { id } = req.params;
    const user = req.user;

    // First check if warehouse exists and belongs to user's organization
    const existingWarehouse = await WarehouseServices.getWarehouseById(id);
    if (!existingWarehouse) throw new ErrorHandler(404, 'Warehouse not found');

    validateOrganizationOwnership(user, existingWarehouse);

    const warehouse = await WarehouseServices.updateWarehouseById(id, {
        name,
        location,
        contact
    });

    sendResponse(res, warehouse, 'Warehouse updated successfully');
});

// Delete a warehouse
const deleteWarehouse = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    // First check if warehouse exists and belongs to user's organization
    const existingWarehouse = await WarehouseServices.getWarehouseById(id);
    if (!existingWarehouse) throw new ErrorHandler(404, 'Warehouse not found');

    validateOrganizationOwnership(user, existingWarehouse);

    const warehouse = await WarehouseServices.deleteWarehouseById(id);

    sendResponse(res, warehouse, 'Warehouse deleted successfully');
});

// Get all warehouses
const getAllWarehouses = wrapAsync(async (req, res) => {
    const user = req.user;

    const organizationFilter = createOrganizationFilter(user);
    const warehouses = await WarehouseServices.getAllWarehouses(organizationFilter);
    if (!warehouses) throw new ErrorHandler(404, 'Warehouses not found');

    sendResponse(res, warehouses, '');
});

// Get a warehouse
const getWarehouse = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const warehouse = await WarehouseServices.getWarehouseById(id);
    if (!warehouse) throw new ErrorHandler(404, 'Warehouse not found');

    validateOrganizationOwnership(user, warehouse);

    sendResponse(res, warehouse, '');
});

module.exports = {
    createWarehouse,
    updateWarehouse,
    deleteWarehouse,
    getAllWarehouses,
    getWarehouse
};
