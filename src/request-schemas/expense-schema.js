const { Joi, Segments } = require('celebrate');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const createExpense = {
    [Segments.BODY]: Joi.object().keys({
        amount: Joi.number().min(0).required().messages({
            'number.min': 'Amount must be at least 0',
            'number.base': 'Amount must be a number'
        }),
        paymentMethod: Joi.string().valid(CONSTANT_ENUM.PAYMENT_METHODS.CASH, CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL, CONSTANT_ENUM.PAYMENT_METHODS.MIXED).optional(),
        cashAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Cash amount must be a number',
            'number.min': 'Cash amount cannot be negative'
        }),
        digitalAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Digital amount must be a number',
            'number.min': 'Digital amount cannot be negative'
        }),
        digitalPaymentMethod: Joi.string().max(200).allow('').optional(),
        transactionId: Joi.string().max(500).allow('').optional(),
        category: Joi.string().required().messages({
            'any.required': 'Category is required',
            'string.base': 'Category must be a string'
        }),
        proofImage: Joi.string().allow(null, '').optional().messages({
            'string.uri': 'Proof image must be a valid URL',
            'string.base': 'Proof image must be a string'
        }),
        expenseDate: Joi.date().required().messages({
            'any.required': 'Expense date is required',
            'date.base': 'Invalid date format'
        }),
        entityType: Joi.alternatives()
            .try(Joi.valid(null, ''), Joi.string().valid('Branch', 'Warehouse', 'General'))
            .optional()
            .messages({
                'alternatives.match': 'Entity type must be either "Branch", "Warehouse", or "General"'
            }),
        // General: entity must be null/empty. Branch/Warehouse: valid ObjectId required.
        // No entityType (non-admin): entity may be null/absent — controller sets location from user.
        entity: Joi.when('entityType', {
            is: 'General',
            then: Joi.valid(null, '').optional(),
            otherwise: Joi.when('entityType', {
                is: Joi.valid('Branch', 'Warehouse'),
                then: Joi.string().hex().length(24).required().messages({
                    'string.hex': 'Invalid entity ID format',
                    'string.length': 'Entity ID must be 24 characters',
                    'any.required': 'Branch or warehouse is required for this expense'
                }),
                otherwise: Joi.valid(null, '').optional()
            })
        })
    })
};

const updateExpense = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Expense ID is required',
            'string.hex': 'Invalid Expense ID format',
            'string.length': 'Expense ID must be 24 characters'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        amount: Joi.number().min(0).required().messages({
            'number.min': 'Amount must be at least 0',
            'number.base': 'Amount must be a number'
        }),
        paymentMethod: Joi.string().valid(CONSTANT_ENUM.PAYMENT_METHODS.CASH, CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL, CONSTANT_ENUM.PAYMENT_METHODS.MIXED).optional(),
        cashAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Cash amount must be a number',
            'number.min': 'Cash amount cannot be negative'
        }),
        digitalAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Digital amount must be a number',
            'number.min': 'Digital amount cannot be negative'
        }),
        digitalPaymentMethod: Joi.string().max(200).allow('').optional(),
        transactionId: Joi.string().max(500).allow('').optional(),
        category: Joi.string().required().messages({
            'any.required': 'Category is required',
            'string.base': 'Category must be a string'
        }),
        proofImage: Joi.string().allow(null, '').optional().messages({
            'string.uri': 'Proof image must be a valid URL',
            'string.base': 'Proof image must be a string'
        }),
        expenseDate: Joi.date().required().messages({
            'any.required': 'Expense date is required',
            'date.base': 'Invalid date format'
        })
    })
};

const deleteExpense = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Expense ID is required',
            'string.hex': 'Invalid Expense ID format',
            'string.length': 'Expense ID must be 24 characters'
        })
    })
};

const getAllExpenses = {
    [Segments.QUERY]: Joi.object().keys({
        page: Joi.number().integer().min(1).optional(),
        limit: Joi.number().integer().min(1).optional(),
        branch: Joi.string().hex().length(24).optional().allow(''),
        warehouse: Joi.string().hex().length(24).optional().allow(''),
        category: Joi.string().optional().allow(''),
        timeFrame: Joi.string().valid('daily', 'monthly', 'annual').optional().allow(''),
        search: Joi.string().optional().allow('')
    })
};

const getExpense = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Expense ID is required',
            'string.hex': 'Invalid Expense ID format',
            'string.length': 'Expense ID must be 24 characters'
        })
    })
};

module.exports = {
    createExpense,
    updateExpense,
    deleteExpense,
    getAllExpenses,
    getExpense
};
