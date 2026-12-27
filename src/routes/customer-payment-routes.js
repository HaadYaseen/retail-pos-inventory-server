const express = require('express');
const customerPaymentRouter = express.Router();
const audit = require('../middleware/audit');
const { celebrate } = require('celebrate');
const CustomerPaymentController = require('../controllers/customer-payment-controllers');
const CustomerPaymentValidator = require('../request-schemas/customer-payment-schema');
const checkAuth = require('../middleware/check-auth');
const authorizedRoles = require('../middleware/authorized-roles');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const checkObjectId = require('../helpers/check-object-id');

const API = {
    GET_ALL_CUSTOMERS_PAYMENT_SUMMARY: '/payment-summary',
    GET_CUSTOMER_PAYMENT_SUMMARY: '/payment-summary/:id',
    GET_CUSTOMER_PAYMENT_HISTORY: '/payment-history/:id',
    GET_CUSTOMERS_OUTSTANDING_BALANCES: '/outstanding-balances',
    MAKE_CUSTOMER_PAYMENT: '/make-payment',
    PAY_CUSTOMER_OPENING_BALANCE: '/pay-opening-balance',
    GET_PENDING_PAYMENTS: '/pending-payments/:id',
    GET_AVAILABLE_CREDITS: '/available-credits/:id',
    APPLY_CREDIT_TO_SALE: '/apply-credit',
    GET_SALE_ITEMS: '/sale-items/:id',
    GET_CUSTOMER_PAYMENT_BY_SALE: '/by-sale/:id',
    GET_CUSTOMER_SALES: '/customer-sales/:id',
    GET_CUSTOMER_PAYMENT_DETAILS: '/payment-details/:id',
    GET_CUSTOMER_STATEMENT_LEDGER: '/statement-ledger/:id'
};

customerPaymentRouter.get(
    API.GET_ALL_CUSTOMERS_PAYMENT_SUMMARY,
    audit,
    checkAuth,
    celebrate(CustomerPaymentValidator.getAllCustomersPaymentSummary),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getAllCustomersPaymentSummary
);

customerPaymentRouter.get(
    API.GET_CUSTOMER_PAYMENT_SUMMARY,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getCustomerPaymentSummary),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getCustomerPaymentSummary
);

customerPaymentRouter.get(
    API.GET_CUSTOMER_PAYMENT_HISTORY,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getCustomerPaymentHistory),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getCustomerPaymentHistory
);

customerPaymentRouter.get(
    API.GET_CUSTOMER_STATEMENT_LEDGER,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getCustomerStatementLedger),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getCustomerStatementLedger
);

customerPaymentRouter.get(
    API.GET_CUSTOMERS_OUTSTANDING_BALANCES,
    audit,
    checkAuth,
    celebrate(CustomerPaymentValidator.getCustomersWithOutstandingBalances),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getCustomersWithOutstandingBalances
);

customerPaymentRouter.post(
    API.MAKE_CUSTOMER_PAYMENT,
    audit,
    checkAuth,
    celebrate(CustomerPaymentValidator.makeCustomerPayment),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.makeCustomerPayment
);

customerPaymentRouter.post(
    API.PAY_CUSTOMER_OPENING_BALANCE,
    audit,
    checkAuth,
    celebrate(CustomerPaymentValidator.payCustomerOpeningBalance),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.payCustomerOpeningBalance
);

customerPaymentRouter.get(
    API.GET_PENDING_PAYMENTS,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getPendingPayments),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getPendingPayments
);

customerPaymentRouter.get(
    API.GET_AVAILABLE_CREDITS,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getAvailableCredits),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getAvailableCredits
);

customerPaymentRouter.post(
    API.APPLY_CREDIT_TO_SALE,
    audit,
    checkAuth,
    celebrate(CustomerPaymentValidator.applyCreditToSale),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER
    ]),
    CustomerPaymentController.applyCreditToSale
);

customerPaymentRouter.get(
    API.GET_SALE_ITEMS,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getSaleItems),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getSaleItems
);

customerPaymentRouter.get(
    API.GET_CUSTOMER_PAYMENT_BY_SALE,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getCustomerPaymentBySale),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getCustomerPaymentBySale
);

customerPaymentRouter.get(
    API.GET_CUSTOMER_SALES,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getCustomerSales),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getCustomerSales
);

customerPaymentRouter.get(
    API.GET_CUSTOMER_PAYMENT_DETAILS,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(CustomerPaymentValidator.getCustomerPaymentDetails),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    CustomerPaymentController.getCustomerPaymentDetails
);

module.exports = customerPaymentRouter;