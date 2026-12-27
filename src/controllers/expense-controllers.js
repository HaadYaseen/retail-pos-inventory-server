const CONSTANT_ENUM = require('../helpers/constant-enums');
const ExpenseServices = require('../services/expense-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const Expense = require('../models/Expense');

const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

const normalizeExpensePaymentSplit = (data) => {
    const amount = Math.round(Number(data.amount || 0));
    const requestedMethod = String(data.paymentMethod || CONSTANT_ENUM.PAYMENT_METHODS.CASH).toLowerCase();
    let cashAmount = data.cashAmount;
    let digitalAmount = data.digitalAmount;

    if (requestedMethod === CONSTANT_ENUM.PAYMENT_METHODS.CASH) {
        cashAmount = amount;
        digitalAmount = 0;
    } else if (requestedMethod === CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL) {
        cashAmount = 0;
        digitalAmount = amount;
    } else {
        const parsedCash = cashAmount !== undefined ? Math.round(Number(cashAmount || 0)) : 0;
        const parsedDigital = digitalAmount !== undefined ? Math.round(Number(digitalAmount || 0)) : 0;
        if (parsedCash < 0 || parsedDigital < 0) {
            throw new ErrorHandler(400, 'Cash and digital amounts cannot be negative');
        }
        if (parsedCash + parsedDigital !== amount) {
            throw new ErrorHandler(400, 'For mixed payment, cash + digital must equal amount');
        }
        if (parsedCash <= 0 && parsedDigital <= 0) {
            throw new ErrorHandler(400, 'For mixed payment, cash or digital amount must be greater than 0');
        }
        cashAmount = parsedCash;
        digitalAmount = parsedDigital;
    }

    if (Number(digitalAmount) > 0 && !String(data.digitalPaymentMethod || '').trim()) {
        throw new ErrorHandler(400, 'Digital payment method is required when digital amount is greater than 0');
    }

    if (Number(digitalAmount) > 0 && !String(data.transactionId || '').trim()) {
        throw new ErrorHandler(400, 'Transaction ID is required when digital amount is greater than 0');
    }

    return {
        paymentMethod: requestedMethod,
        cashAmount: Number(cashAmount) || 0,
        digitalAmount: Number(digitalAmount) || 0,
        digitalPaymentMethod: String(data.digitalPaymentMethod || '').trim(),
        transactionId: String(data.transactionId || '').trim()
    };
};

const checkExpenseAccess = (user, expense) => {
    if (user.role === CONSTANT_ENUM.USER_ROLE.ADMIN) return true;

    return user[expense.entityType]?._id.toString() === expense.entity.toString();
};

const createExpense = wrapAsync(async (req, res) => {
    const user = req.user;
    const { amount, category, proofImage, expenseDate, entityType, entity } = res.locals.jsonReq;
    const paymentData = normalizeExpensePaymentSplit(res.locals.jsonReq);

    let finalEntityType, finalEntity;

    if (user.role === CONSTANT_ENUM.USER_ROLE.ADMIN) {
        // Admin can create expenses for any branch/warehouse or general
        if (!entityType) {
            throw new ErrorHandler(400, 'Entity type is required for admin expense creation');
        }

        if (!['Branch', 'Warehouse', 'General'].includes(entityType)) {
            throw new ErrorHandler(400, 'Entity type must be either "Branch", "Warehouse", or "General"');
        }

        if (entityType === 'General') {
            // For general expenses, entity is not required
            finalEntityType = entityType;
            finalEntity = null;
        } else {
            // For Branch/Warehouse, entity is required
            if (!entity) {
                throw new ErrorHandler(400, 'Entity ID is required for Branch/Warehouse expense creation');
            }
            finalEntityType = entityType;
            finalEntity = entity;
        }
    } else {
        // Non-admin users: determine entity type based on role
        const entityConfig = {
            [CONSTANT_ENUM.USER_ROLE.MANAGER]: ['Branch', user.branch?._id],
            [CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER]: ['Warehouse', user.warehouse?._id]
        };

        [finalEntityType, finalEntity] = entityConfig[user.role] || [];

        if (!finalEntity) {
            throw new ErrorHandler(400, 'User is not associated with any valid location');
        }
    }

    // Prepare expense data, handling optional proofImage
    const expenseData = {
        entityType: finalEntityType,
        entity: finalEntity,
        amount,
        ...paymentData,
        category,
        expenseDate: new Date(expenseDate),
        addedBy: user._id,
        organization: user?.organization?._id || user?.organization
    };

    // Only add proofImage if it's provided and not empty
    if (proofImage && proofImage.trim() !== '') {
        expenseData.proofImage = proofImage;
    }

    const expense = await ExpenseServices.createExpense(expenseData);

    sendResponse(res, expense, 'Expense created successfully');
});

const updateExpense = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    const organization = req?.user?.organization?._id || req?.user?.organization;
    const updateData = res.locals.jsonReq;
    const existingExpense = await ExpenseServices.getExpenseById(id);

    if (!existingExpense) throw new ErrorHandler(404, 'Expense not found');

    // Check organization access first
    if (existingExpense.organization.toString() !== organization.toString()) {
        throw new ErrorHandler(403, 'Unauthorized access to this expense');
    }

    // Admin can modify any expense but can't change location association
    if (user.role !== CONSTANT_ENUM.USER_ROLE.ADMIN) {
        // Verify user has access to the existing expense's location
        const validEntity = user[existingExpense.entityType]?._id.toString();
        if (validEntity !== existingExpense.entity.toString()) {
            throw new ErrorHandler(403, 'Unauthorized access to this expense');
        }

        // Prevent changing entity type/ID for non-admins
        delete updateData.entityType;
        delete updateData.entity;
    }

    const paymentData = normalizeExpensePaymentSplit(updateData);
    const updatedExpense = await ExpenseServices.updateExpenseById(id, { ...updateData, ...paymentData });
    sendResponse(res, updatedExpense, 'Expense updated successfully');
});

const deleteExpense = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const organization = req?.user?.organization?._id || req?.user?.organization;
    const existingExpense = await ExpenseServices.getExpenseById(id);

    if (!existingExpense) throw new ErrorHandler(404, 'Expense not found');

    // Check organization access first
    if (existingExpense.organization.toString() !== organization.toString()) {
        throw new ErrorHandler(403, 'Unauthorized access to this expense');
    }

    const hasAccess = checkExpenseAccess(req.user, existingExpense);
    if (!hasAccess) {
        throw new ErrorHandler(403, 'You do not have permission to delete this expense');
    }

    const expense = await ExpenseServices.deleteExpenseById(id);
    sendResponse(res, expense, 'Expense deleted successfully');
});

const getAllExpenses = wrapAsync(async (req, res) => {
    const user = req.user;
    const { limit = 10, page = 1, branch, warehouse, category, timeFrame, search } = req.query;

    const organization = req?.user?.organization?._id || req?.user?.organization;
    let filter = { organization };

    // Role-based base filter
    if (user.role !== CONSTANT_ENUM.USER_ROLE.ADMIN) {
        const entityType = user.role === CONSTANT_ENUM.USER_ROLE.MANAGER ? 'Branch' : 'Warehouse';
        filter = {
            ...filter,
            entityType,
            entity: user[entityType.toLowerCase()]._id
        };
    } else {
        if (branch) {
            filter = { ...filter, entityType: 'Branch', entity: branch };
        } else if (warehouse) {
            filter = { ...filter, entityType: 'Warehouse', entity: warehouse };
        }
    }

    const result = await ExpenseServices.getAllExpenses(filter, {
        limit: parseInt(limit, 10),
        page: parseInt(page, 10),
        timeFrame,
        category,
        search
    });

    sendResponse(res, result);
});

const getExpense = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const organization = req?.user?.organization?._id || req?.user?.organization;

    const expense = await ExpenseServices.getExpenseById(id);

    if (!expense) throw new ErrorHandler(404, 'Expense not found');

    // Check organization access first
    if (expense.organization.toString() !== organization.toString()) {
        throw new ErrorHandler(403, 'Unauthorized access to this expense');
    }

    if (!checkExpenseAccess(req.user, expense)) {
        throw new ErrorHandler(403, 'Unauthorized access to this expense');
    }

    sendResponse(res, expense);
});

module.exports = {
    createExpense,
    updateExpense,
    deleteExpense,
    getAllExpenses,
    getExpense
};
