const express = require('express');
const supplierAccountingRouter = express.Router();
const audit = require('../middleware/audit');
const { celebrate } = require('celebrate');
const SupplierAccountingController = require('../controllers/supplier-accounting-controllers');
const SupplierAccountingValidator = require('../request-schemas/supplier-accounting-schema');
const checkAuth = require('../middleware/check-auth');
const authorizedRoles = require('../middleware/authorized-roles');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const checkObjectId = require('../helpers/check-object-id');

const API = {
    GET_SUPPLIER_ACCOUNTING_LEDGER: '/ledger/:id',
    GET_ALL_SUPPLIERS_ACCOUNTING_LEDGER: '/ledgers',
    GET_PURCHASES_ACCOUNTING_DATA: '/purchases-accounting',
    GET_INVENTORY_ACCOUNTING_SUMMARY: '/inventory-accounting',
    GET_ACCOUNTS_PAYABLE_AGING: '/payables-aging',
    GET_PURCHASE_JOURNAL_ENTRIES: '/purchase/:id/journal-entries'
};

supplierAccountingRouter.get(
    API.GET_SUPPLIER_ACCOUNTING_LEDGER,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(SupplierAccountingValidator.getSupplierAccountingLedger),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.PURCHASER
    ]),
    SupplierAccountingController.getSupplierAccountingLedger
);

supplierAccountingRouter.get(
    API.GET_ALL_SUPPLIERS_ACCOUNTING_LEDGER,
    audit,
    checkAuth,
    celebrate(SupplierAccountingValidator.getAllSuppliersAccountingLedger),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.PURCHASER
    ]),
    SupplierAccountingController.getAllSuppliersAccountingLedger
);

supplierAccountingRouter.get(
    API.GET_PURCHASES_ACCOUNTING_DATA,
    audit,
    checkAuth,
    celebrate(SupplierAccountingValidator.getPurchasesAccountingData),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.PURCHASER
    ]),
    SupplierAccountingController.getPurchasesAccountingData
);

supplierAccountingRouter.get(
    API.GET_INVENTORY_ACCOUNTING_SUMMARY,
    audit,
    checkAuth,
    celebrate(SupplierAccountingValidator.getInventoryAccountingSummary),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER
    ]),
    SupplierAccountingController.getInventoryAccountingSummary
);

supplierAccountingRouter.get(
    API.GET_ACCOUNTS_PAYABLE_AGING,
    audit,
    checkAuth,
    celebrate(SupplierAccountingValidator.getAccountsPayableAging),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER
    ]),
    SupplierAccountingController.getAccountsPayableAging
);

supplierAccountingRouter.get(
    API.GET_PURCHASE_JOURNAL_ENTRIES,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(SupplierAccountingValidator.getPurchaseJournalEntries),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.PURCHASER
    ]),
    SupplierAccountingController.getPurchaseJournalEntries
);

module.exports = supplierAccountingRouter;

