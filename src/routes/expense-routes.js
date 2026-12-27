const express = require('express');
const expenseRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const ExpenseValidator = require('../request-schemas/expense-schema.js');
const ExpenseController = require('../controllers/expense-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const authorizedRoles = require('../middleware/authorized-roles.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_EXPENSE: '/create',
    UPDATE_EXPENSE: '/update/:id',
    DELETE_EXPENSE: '/delete/:id',
    GET_EXPENSE: '/get/:id',
    GET_ALL_EXPENSES: '/all'
};

// Get an expense by ID
expenseRouter.get(
    API.GET_EXPENSE,
    checkAuth,
    checkObjectId,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(ExpenseValidator.getExpense),
    ExpenseController.getExpense
);

// Create new expense
expenseRouter.post(
    API.CREATE_EXPENSE,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(ExpenseValidator.createExpense),
    ExpenseController.createExpense
);

// Update existing expense
expenseRouter.put(
    API.UPDATE_EXPENSE,
    checkAuth,
    checkObjectId,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(ExpenseValidator.updateExpense),
    ExpenseController.updateExpense
);

// Delete expense
expenseRouter.put(API.DELETE_EXPENSE, checkAuth, checkObjectId, authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), audit, celebrate(ExpenseValidator.deleteExpense), ExpenseController.deleteExpense);

// Get all expenses
expenseRouter.get(
    API.GET_ALL_EXPENSES,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    audit,
    celebrate(ExpenseValidator.getAllExpenses),
    ExpenseController.getAllExpenses
);

module.exports = expenseRouter;
