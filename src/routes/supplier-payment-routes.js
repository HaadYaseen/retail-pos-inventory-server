const express = require('express');
const supplierPaymentRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const supplierPaymentSchema = require('../request-schemas/supplier-payment-schema.js');
const SupplierPaymentController = require('../controllers/supplier-payment-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    GET_ALL_SUPPLIERS_PAYMENT_SUMMARY: '/payment-summary',
    GET_SUPPLIER_PAYMENT_SUMMARY: '/payment-summary/:id',
    GET_SUPPLIER_PAYMENT_HISTORY: '/payment-history/:id',
    GET_SUPPLIER_STATEMENT_LEDGER: '/statement-ledger/:id',
    GET_SUPPLIERS_OUTSTANDING_BALANCES: '/outstanding-balances',
    MAKE_SUPPLIER_PAYMENT: '/make-payment',
    PAY_SUPPLIER_OPENING_BALANCE: '/pay-opening-balance',
    GET_PENDING_PAYMENTS: '/pending-payments/:id',
    GET_AVAILABLE_CREDITS: '/available-credits/:id',
    APPLY_CREDIT_TO_PURCHASE: '/apply-credit',
    GET_PURCHASE_ITEMS: '/purchase-items/:id'
};

// Get all suppliers with their payment summaries
supplierPaymentRouter.get(
    API.GET_ALL_SUPPLIERS_PAYMENT_SUMMARY,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.getAllSuppliersPaymentSummary),
    SupplierPaymentController.getAllSuppliersPaymentSummary
);

// Get payment summary for a specific supplier
supplierPaymentRouter.get(
    API.GET_SUPPLIER_PAYMENT_SUMMARY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.getSupplierPaymentSummary),
    SupplierPaymentController.getSupplierPaymentSummary
);

// Get detailed payment history for a supplier
supplierPaymentRouter.get(
    API.GET_SUPPLIER_PAYMENT_HISTORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.getSupplierPaymentHistory),
    SupplierPaymentController.getSupplierPaymentHistory
);

supplierPaymentRouter.get(
    API.GET_SUPPLIER_STATEMENT_LEDGER,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.getSupplierStatementLedger),
    SupplierPaymentController.getSupplierStatementLedger
);

// Get suppliers with outstanding balances
supplierPaymentRouter.get(
    API.GET_SUPPLIERS_OUTSTANDING_BALANCES,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.getSuppliersWithOutstandingBalances),
    SupplierPaymentController.getSuppliersWithOutstandingBalances
);

// Make a payment to supplier (installment payment)
supplierPaymentRouter.post(
    API.MAKE_SUPPLIER_PAYMENT,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.makeSupplierPayment),
    SupplierPaymentController.makeSupplierPayment
);

supplierPaymentRouter.post(
    API.PAY_SUPPLIER_OPENING_BALANCE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.paySupplierOpeningBalance),
    SupplierPaymentController.paySupplierOpeningBalance
);

// Get pending payments for a supplier
supplierPaymentRouter.get(
    API.GET_PENDING_PAYMENTS,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.getPendingPayments),
    SupplierPaymentController.getPendingPayments
);

// Get available credits for a supplier
supplierPaymentRouter.get(
    API.GET_AVAILABLE_CREDITS,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.getAvailableCredits),
    SupplierPaymentController.getAvailableCredits
);

// Apply credit to a purchase
supplierPaymentRouter.post(
    API.APPLY_CREDIT_TO_PURCHASE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.applyCreditToPurchase),
    SupplierPaymentController.applyCreditToPurchase
);

// Get items (stocks) for a specific purchase
supplierPaymentRouter.get(
    API.GET_PURCHASE_ITEMS,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.warehouses, PERMISSION_SCOPES.branches),
    audit,
    celebrate(supplierPaymentSchema.getPurchaseItems),
    SupplierPaymentController.getPurchaseItems
);

module.exports = supplierPaymentRouter;
