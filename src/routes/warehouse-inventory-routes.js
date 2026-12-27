const express = require('express');
const warehouseInventoryRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const WarehouseInventoryValidator = require('../request-schemas/warehouse-inventory-schema.js');
const WarehouseInventoryController = require('../controllers/warehouse-inventory-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_INVENTORY: '/create',
    CREATE_BULK_INVENTORY: '/bulk-create',
    INCREASE_INVENTORY: '/increase/:id',
    UPDATE_INVENTORY: '/update/:id',
    DELETE_INVENTORY: '/delete/:id',
    GET_INVENTORY: '/get/:id',
    GET_WAREHOUSE_INVENTORIES: '/warehouse/:id',
    GET_PAGINATED_WAREHOUSE_INVENTORIES: '/paginated/:id',
    GET_ALL_INVENTORIES: '/all',
    GET_WAREHOUSE_INVENTORIES_BY_PRODUCT_VARIANT_BARCODE: '/barcode/:barcode',
    RETURN_TO_SUPPLIER: '/return-to-supplier',
    RETURN_BULK_TO_SUPPLIER: '/bulk-return-to-supplier'
};

// Get specific inventory entry
warehouseInventoryRouter.get(
    API.GET_INVENTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.getWarehouseInventory),
    WarehouseInventoryController.getWarehouseInventory
);

// Create new inventory entry
warehouseInventoryRouter.post(
    API.CREATE_INVENTORY,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.createSingleWarehouseInventory),
    WarehouseInventoryController.createSingleWarehouseInventory
);

// Create bulk inventory entries
warehouseInventoryRouter.post(
    API.CREATE_BULK_INVENTORY,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.createBulkWarehouseInventory),
    WarehouseInventoryController.createBulkWarehouseInventory
);

// Increase inventory entry
warehouseInventoryRouter.put(
    API.INCREASE_INVENTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.increaseWarehouseInventory),
    WarehouseInventoryController.increaseWarehouseInventory
);

// Update inventory entry
warehouseInventoryRouter.put(
    API.UPDATE_INVENTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.updateWarehouseInventory),
    WarehouseInventoryController.updateWarehouseInventory
);

// Delete inventory entry
warehouseInventoryRouter.delete(
    API.DELETE_INVENTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.deleteWarehouseInventory),
    WarehouseInventoryController.deleteWarehouseInventory
);

// Get inventories by warehouse ID
warehouseInventoryRouter.get(
    API.GET_WAREHOUSE_INVENTORIES,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.getWarehouseInventoriesByWarehouseId),
    WarehouseInventoryController.getWarehouseInventoriesByWarehouseId
);

// Get paginated inventories by warehouse ID
warehouseInventoryRouter.get(
    API.GET_PAGINATED_WAREHOUSE_INVENTORIES,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.getPaginatedWarehouseInventories),
    WarehouseInventoryController.getPaginatedWarehouseInventories
);

// Get all inventories
warehouseInventoryRouter.get(
    API.GET_ALL_INVENTORIES,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.getAllWarehouseInventories),
    WarehouseInventoryController.getAllWarehouseInventories
);

// Get inventories by product variant barcode
warehouseInventoryRouter.get(
    API.GET_WAREHOUSE_INVENTORIES_BY_PRODUCT_VARIANT_BARCODE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.getWarehouseInventoriesByProductVariantBarcode),
    WarehouseInventoryController.getWarehouseInventoriesByProductVariantBarcode
);

// Return inventory to supplier
warehouseInventoryRouter.post(
    API.RETURN_TO_SUPPLIER,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.returnToSupplier),
    WarehouseInventoryController.returnToSupplier
);

// Return bulk inventory to supplier
warehouseInventoryRouter.post(
    API.RETURN_BULK_TO_SUPPLIER,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.inventory_transfers),
    audit,
    celebrate(WarehouseInventoryValidator.returnBulkToSupplier),
    WarehouseInventoryController.returnBulkToSupplier
);

module.exports = warehouseInventoryRouter;
