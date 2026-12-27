const express = require('express');
const router = express.Router();
const { celebrate, Joi } = require('celebrate');
const checkAuth = require('../middleware/check-auth');
const authorizedRoles = require('../middleware/authorized-roles');
const audit = require('../middleware/audit');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const {
    getCustomerCredits,
    getCustomerDebts,
    applyCreditToSale,
    payDebt,
    getCustomersWithCredits,
    getCustomersWithDebts,
    getCreditDebtSummary,
    deleteCredit,
    deleteDebt
} = require('../controllers/customer-credit-debt-controllers');

// Validation schemas
const applyCreditSchema = {
    body: Joi.object({
        creditId: Joi.string().required(),
        saleId: Joi.string().required(),
        amountToApply: Joi.number().min(0.01).required()
    })
};

const payDebtSchema = {
    body: Joi.object({
        debtId: Joi.string().required(),
        amountToPay: Joi.number().min(0.01).required(),
        paymentMethod: Joi.string().valid('cash', 'digital').optional(),
        transactionId: Joi.string().optional(),
        notes: Joi.string().max(500).optional()
    })
};

const querySchema = {
    query: Joi.object({
        page: Joi.number().integer().min(1).optional(),
        limit: Joi.number().integer().min(1).max(100).optional(),
        status: Joi.string().valid('all', 'has_credits', 'has_debts', 'outstanding').optional()
    })
};

// Routes

// Get customer credits
router.get('/credits/:id', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    getCustomerCredits
);

// Get customer debts
router.get('/debts/:id', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    getCustomerDebts
);

// Apply credit to sale
router.post('/credits/apply', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    celebrate(applyCreditSchema),
    applyCreditToSale
);

// Pay debt
router.post('/debts/pay', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    celebrate(payDebtSchema),
    payDebt
);

// Get customers with credits
router.get('/customers/credits', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    celebrate(querySchema),
    getCustomersWithCredits
);

// Get customers with debts
router.get('/customers/debts', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    celebrate(querySchema),
    getCustomersWithDebts
);

// Get credit and debt summary for dashboard
router.get('/summary', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    getCreditDebtSummary
);

// Delete credit (soft delete)
router.delete('/credits/:id', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER
    ]),
    deleteCredit
);

// Delete debt (soft delete)
router.delete('/debts/:id', 
    audit,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER
    ]),
    deleteDebt
);

module.exports = router;
