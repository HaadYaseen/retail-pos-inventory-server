const express = require('express');
const warehouseRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const WarehouseValidator = require('..//request-schemas/warehouse-schema.js');
const WarehouseController = require('../controllers/warehouse-controller.js');
const checkAuth = require('../middleware/check-auth.js');
// const authorizedRoles = require('../middleware/authorized-roles.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
// const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_WAREHOUSE: '/create',
    UPDATE_WAREHOUSE: '/update/:id',
    DELETE_WAREHOUSE: '/delete/:id',
    GET_WAREHOUSE: '/get/:id',
    GET_ALL_WAREHOUSES: '/all'
};

// Get a warehouse by ID
warehouseRouter.get(
    API.GET_WAREHOUSE,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.warehouses),
    audit,
    celebrate(WarehouseValidator.getWarehouse),
    WarehouseController.getWarehouse
);

// Create a new warehouse
warehouseRouter.post(API.CREATE_WAREHOUSE, checkAuth, authorizePermissions(PERMISSION_SCOPES.warehouses), audit, celebrate(WarehouseValidator.createWarehouse), WarehouseController.createWarehouse);

// Update a warehouse by ID
warehouseRouter.put(API.UPDATE_WAREHOUSE, checkAuth, authorizePermissions(PERMISSION_SCOPES.warehouses), audit, celebrate(WarehouseValidator.updateWarehouse), WarehouseController.updateWarehouse);

// Delete a warehouse by ID
warehouseRouter.delete(
    API.DELETE_WAREHOUSE,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.warehouses),
    audit,
    celebrate(WarehouseValidator.deleteWarehouse),
    WarehouseController.deleteWarehouse
);

// Get all warehouses
warehouseRouter.get(
    API.GET_ALL_WAREHOUSES,
    checkAuth,
    authorizePermissions(
        PERMISSION_SCOPES.warehouses,
        PERMISSION_SCOPES.stocks,
        PERMISSION_SCOPES.sales,
        PERMISSION_SCOPES.dashboard
    ),
    audit,
    celebrate(WarehouseValidator.getAllWarehouses),
    WarehouseController.getAllWarehouses
);

module.exports = warehouseRouter;
