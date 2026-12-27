const express = require('express');
const customerAccountingRouter = express.Router();
const audit = require('../middleware/audit');
const { celebrate } = require('celebrate');
const CustomerAccountingController = require('../controllers/customer-accounting-controllers');
const CustomerAccountingValidator = require('../request-schemas/customer-accounting-schema');
const checkAuth = require('../middleware/check-auth');
const authorizedRoles = require('../middleware/authorized-roles');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const checkObjectId = require('../helpers/check-object-id');

const API = {
    GET_CUSTOMER_ACCOUNTING_LEDGER: '/ledger/:id',
    GET_ALL_CUSTOMERS_ACCOUNTING_LEDGER: '/ledgers',
    GET_SALES_ACCOUNTING_DATA: '/sales-accounting',
    GET_INVENTORY_ACCOUNTING_SUMMARY: '/inventory-accounting',
    GET_ACCOUNTS_RECEIVABLE_AGING: '/receivables-aging',
    GET_SALE_JOURNAL_ENTRIES: '/sale/:id/journal-entries'
};

customerAccountingRouter.get(
    API.GET_CUSTOMER_ACCOUNTING_LEDGER,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerAccountingValidator.getCustomerAccountingLedger),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerAccountingController.getCustomerAccountingLedger
);

customerAccountingRouter.get(
    API.GET_ALL_CUSTOMERS_ACCOUNTING_LEDGER,
    audit,
    checkAuth,
    celebrate(CustomerAccountingValidator.getAllCustomersAccountingLedger),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerAccountingController.getAllCustomersAccountingLedger
);

customerAccountingRouter.get(
    API.GET_SALES_ACCOUNTING_DATA,
    audit,
    checkAuth,
    celebrate(CustomerAccountingValidator.getSalesAccountingData),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerAccountingController.getSalesAccountingData
);

customerAccountingRouter.get(
    API.GET_INVENTORY_ACCOUNTING_SUMMARY,
    audit,
    checkAuth,
    celebrate(CustomerAccountingValidator.getInventoryAccountingSummary),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER
    ]),
    CustomerAccountingController.getInventoryAccountingSummary
);

customerAccountingRouter.get(
    API.GET_ACCOUNTS_RECEIVABLE_AGING,
    audit,
    checkAuth,
    celebrate(CustomerAccountingValidator.getAccountsReceivableAging),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER
    ]),
    CustomerAccountingController.getAccountsReceivableAging
);

customerAccountingRouter.get(
    API.GET_SALE_JOURNAL_ENTRIES,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerAccountingValidator.getSaleJournalEntries),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerAccountingController.getSaleJournalEntries
);

module.exports = customerAccountingRouter;

