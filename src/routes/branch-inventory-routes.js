const express = require('express');
const inventoryRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const BranchInventoryValidator = require('../request-schemas/branch-inventory-schema.js');
const BranchInventoryController = require('../controllers/branch-inventory-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const checkObjectId = require('../helpers/check-object-id.js');


const API = {
    CREATE_INVENTORY: '/create',
    CREATE_BULK_INVENTORY: '/bulk-create',
    UPDATE_INVENTORY: '/update/:id',
    INCREASE_INVENTORY: '/increase/:id',
    DELETE_INVENTORY: '/delete/:id',
    GET_INVENTORY: '/get/:id',
    GET_BRANCH_INVENTORIES: '/branch/:id',
    GET_PAGINATED_BRANCH_INVENTORIES: '/paginated/:id',
    GET_ALL_INVENTORIES: '/all',
    GET_BRANCH_INVENTORIES_BY_PRODUCT_VARIANT_BARCODE: '/barcode/:barcode',
    RETURN_FROM_BRANCH: '/return-from-branch',
    BULK_RETURN_FROM_BRANCH: '/bulk-return-from-branch'
};

// Create new inventory entry
inventoryRouter.post(
    API.CREATE_INVENTORY,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks),
    audit,
    celebrate(BranchInventoryValidator.createBranchInventory),
    BranchInventoryController.createSinglebranchInventory
);

// Create bulk inventory entries
inventoryRouter.post(
    API.CREATE_BULK_INVENTORY,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks),
    audit,
    celebrate(BranchInventoryValidator.createBulkBranchInventory),
    BranchInventoryController.createBulkBranchInventory
);

// Update inventory entry
inventoryRouter.put(
    API.UPDATE_INVENTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks),
    audit,
    celebrate(BranchInventoryValidator.updateBranchInventory),
    BranchInventoryController.updateBranchInventory
);

// Increase inventory entry
inventoryRouter.put(
    API.INCREASE_INVENTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks),
    audit,
    celebrate(BranchInventoryValidator.increaseBranchInventory),
    BranchInventoryController.increaseBranchInventory
);

// Get specific inventory entry
inventoryRouter.get(
    API.GET_INVENTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.sales),
    audit,
    celebrate(BranchInventoryValidator.getBranchInventory),
    BranchInventoryController.getBranchInventory
);

// Delete inventory entry
inventoryRouter.delete(
    API.DELETE_INVENTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks),
    audit,
    celebrate(BranchInventoryValidator.deleteBranchInventory),
    BranchInventoryController.deleteBranchInventory
);

// Get inventories by branch ID
inventoryRouter.get(
    API.GET_BRANCH_INVENTORIES,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.sales),
    audit,
    celebrate(BranchInventoryValidator.getBranchInventoriesByBranchId),
    BranchInventoryController.getBranchInventoriesByBranchId
);

// Get paginated inventories by branch ID
inventoryRouter.get(
    API.GET_PAGINATED_BRANCH_INVENTORIES,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.sales),
    audit,
    celebrate(BranchInventoryValidator.getPaginatedBranchInventories),
    BranchInventoryController.getPaginatedBranchInventories
);

// Get all inventories
inventoryRouter.get(
    API.GET_ALL_INVENTORIES,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.sales),
    audit,
    celebrate(BranchInventoryValidator.getAllBranchInventories),
    BranchInventoryController.getAllBranchInventories
);

// Get inventories by product variant barcode
inventoryRouter.get(
    API.GET_BRANCH_INVENTORIES_BY_PRODUCT_VARIANT_BARCODE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.sales),
    audit,
    celebrate(BranchInventoryValidator.getBranchInventoriesByProductVariantBarcode),
    BranchInventoryController.getBranchInventoriesByProductVariantBarcode
);

// Return inventory from branch
inventoryRouter.post(
    API.RETURN_FROM_BRANCH,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks),
    audit,
    celebrate(BranchInventoryValidator.returnFromBranch),
    BranchInventoryController.returnFromBranch
);

// Bulk return inventory from branch
inventoryRouter.post(
    API.BULK_RETURN_FROM_BRANCH,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.branches, PERMISSION_SCOPES.stocks),
    audit,
    celebrate(BranchInventoryValidator.bulkReturnFromBranch),
    BranchInventoryController.bulkReturnFromBranch
);

module.exports = inventoryRouter;
