const express = require('express');
const transferRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const TransferValidator = require('../request-schemas/transfer-inventory-schema.js');
const TransferController = require('../controllers/transfer-inventory-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const authorizedRoles = require('../middleware/authorized-roles.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_TRANSFER: '/create',
    CREATE_WAREHOUSE_TO_BRANCH_TRANSFER: '/warehouse-to-branch',
    CREATE_BRANCH_TO_WAREHOUSE_RETURN: '/branch-to-warehouse',
    CREATE_BULK_TRANSFER: '/create-bulk',
    // UPDATE_TRANSFER: '/update/:id',
    DELETE_TRANSFER: '/delete/:id',
    GET_TRANSFER: '/get/:id',
    GET_TRANSFERS_BY_WAREHOUSE: '/warehouse/:id',
    GET_TRANSFERS_BY_BRANCH: '/branch/:id',
    GET_ALL_TRANSFERS: '/all'
};

// Get specific transfer entry
transferRouter.get(
    API.GET_TRANSFER,
    checkAuth,
    checkObjectId,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER
        // CONSTANT_ENUM.USER_ROLE.SALES_PERSON
    ]),
    audit,
    celebrate(TransferValidator.getTransfer),
    TransferController.getTransfer
);

// Create warehouse to branch transfer
transferRouter.post(
    API.CREATE_WAREHOUSE_TO_BRANCH_TRANSFER,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER, CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(TransferValidator.createWarehouseToBranchTransfer),
    TransferController.createWarehouseToBranchTransfer
);

// Create branch to warehouse return
transferRouter.post(
    API.CREATE_BRANCH_TO_WAREHOUSE_RETURN,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER, CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(TransferValidator.createBranchToWarehouseReturn),
    TransferController.createBranchToWarehouseReturn
);

// Create new transfer entry
transferRouter.post(
    API.CREATE_TRANSFER,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER, CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(TransferValidator.createTransfer),
    TransferController.createTransfer
);

// Create bulk transfer entries
transferRouter.post(
    API.CREATE_BULK_TRANSFER,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER, CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(TransferValidator.createBulkTransfer),
    TransferController.createBulkTransfer
);

// // Update transfer entry
// transferRouter.put(
//     API.UPDATE_TRANSFER,
//     checkAuth,
//     checkObjectId,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER]),
//     audit,
//     celebrate(TransferValidator.updateTransfer),
//     TransferController.updateTransfer
// );

// Delete transfer entry
transferRouter.delete(
    API.DELETE_TRANSFER,
    checkAuth,
    checkObjectId,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(TransferValidator.deleteTransfer),
    TransferController.deleteTransfer
);

// Get transfers by warehouse ID
transferRouter.get(
    API.GET_TRANSFERS_BY_WAREHOUSE,
    checkAuth,
    checkObjectId,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER
        // CONSTANT_ENUM.USER_ROLE.SALES_PERSON
    ]),
    audit,
    celebrate(TransferValidator.getTransfersByWarehouseId),
    TransferController.getTransfersByWarehouseId
);

// Get transfers by branch ID
transferRouter.get(
    API.GET_TRANSFERS_BY_BRANCH,
    checkAuth,
    checkObjectId,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER
        // CONSTANT_ENUM.USER_ROLE.SALES_PERSON
    ]),
    audit,
    celebrate(TransferValidator.getTransfersByBranchId),
    TransferController.getTransfersByBranchId
);

// Get all transfers
transferRouter.get(
    API.GET_ALL_TRANSFERS,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.INVENTORY_TRANSFER_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER
        // CONSTANT_ENUM.USER_ROLE.SALES_PERSON
    ]),
    audit,
    celebrate(TransferValidator.getAllTransfers),
    TransferController.getAllTransfers
);

module.exports = transferRouter;
