const Joi = require('joi');
const CONSTANT_ENUM = require('../helpers/constant-enums');

// Schema for getting all suppliers payment summary
const getAllSuppliersPaymentSummary = {
    query: Joi.object().keys({
        search: Joi.string().optional().allow('').messages({
            'string.base': 'Search must be a string'
        }),
        status: Joi.string().valid('active', 'inactive').optional().messages({
            'any.only': 'Status must be either active or inactive'
        }),
        balanceType: Joi.string().valid('all', 'credit', 'debt', 'balanced', 'outstanding').optional().messages({
            'any.only': 'Balance type must be one of: all, credit, debt, balanced, outstanding'
        }),
        sortBy: Joi.string().valid('name', 'netBalance', 'totalPurchases', 'totalRemaining').optional().messages({
            'any.only': 'Sort by must be one of: name, netBalance, totalPurchases, totalRemaining'
        }),
        sortOrder: Joi.string().valid('asc', 'desc').optional().messages({
            'any.only': 'Sort order must be either asc or desc'
        }),
        limit: Joi.number().integer().min(1).max(100).optional().messages({
            'number.base': 'Limit must be a number',
            'number.integer': 'Limit must be an integer',
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit cannot exceed 100'
        }),
        page: Joi.number().integer().min(1).optional().messages({
            'number.base': 'Page must be a number',
            'number.integer': 'Page must be an integer',
            'number.min': 'Page must be at least 1'
        })
    })
};

// Schema for getting supplier payment summary
const getSupplierPaymentSummary = {
    params: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Supplier ID is required',
            'string.base': 'Supplier ID must be a string'
        })
    })
};

// Schema for getting supplier payment history
const getSupplierPaymentHistory = {
    params: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Supplier ID is required',
            'string.base': 'Supplier ID must be a string'
        })
    }),
    query: Joi.object().keys({
        startDate: Joi.date().iso().optional().messages({
            'date.base': 'Start date must be a valid date',
            'date.format': 'Start date must be in ISO format'
        }),
        endDate: Joi.date().iso().optional().messages({
            'date.base': 'End date must be a valid date',
            'date.format': 'End date must be in ISO format'
        }),
        type: Joi.string()
            .valid('purchase', 'return', 'payment', 'credit_applied', 'opening_settlement', 'opening_balance', 'all')
            .optional()
            .messages({
                'any.only':
                    'Type must be one of: purchase, return, payment, credit_applied, opening_settlement, opening_balance, all'
            }),
        limit: Joi.number().integer().min(1).max(200).optional().messages({
            'number.base': 'Limit must be a number',
            'number.integer': 'Limit must be an integer',
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit cannot exceed 200'
        }),
        page: Joi.number().integer().min(1).optional().messages({
            'number.base': 'Page must be a number',
            'number.integer': 'Page must be an integer',
            'number.min': 'Page must be at least 1'
        })
    })
};

const getSupplierStatementLedger = {
    params: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Supplier ID is required',
            'string.base': 'Supplier ID must be a string'
        })
    }),
    query: Joi.object().keys({
        from: Joi.date().iso().optional(),
        to: Joi.date().iso().optional(),
        startDate: Joi.date().iso().optional(),
        endDate: Joi.date().iso().optional(),
        types: Joi.string().optional().allow('')
    })
};

// Schema for getting suppliers with outstanding balances
const getSuppliersWithOutstandingBalances = {
    query: Joi.object().keys({
        balanceType: Joi.string().valid('all', 'debt', 'credit', 'balanced', 'outstanding').optional().messages({
            'any.only': 'Balance type must be one of: all, debt, credit, balanced, outstanding'
        }),
        sortBy: Joi.string().valid('name', 'netBalance').optional().messages({
            'any.only': 'Sort by must be one of: name, netBalance'
        }),
        sortOrder: Joi.string().valid('asc', 'desc').optional().messages({
            'any.only': 'Sort order must be either asc or desc'
        }),
        limit: Joi.number().integer().min(1).max(100).optional().messages({
            'number.base': 'Limit must be a number',
            'number.integer': 'Limit must be an integer',
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit cannot exceed 100'
        }),
        page: Joi.number().integer().min(1).optional().messages({
            'number.base': 'Page must be a number',
            'number.integer': 'Page must be an integer',
            'number.min': 'Page must be at least 1'
        })
    })
};

const paySupplierOpeningBalance = {
    body: Joi.object().keys({
        supplierId: Joi.string().required().messages({
            'any.required': 'Supplier ID is required',
            'string.base': 'Supplier ID must be a string'
        }),
        paymentAmount: Joi.number().positive().required().messages({
            'any.required': 'Payment amount is required',
            'number.base': 'Payment amount must be a number',
            'number.positive': 'Payment amount must be positive'
        }),
        paymentMethod: Joi.string().valid(...Object.values(CONSTANT_ENUM.PAYMENT_METHODS)).required().messages({
            'any.required': 'Payment method is required',
            'any.only': `Payment method must be one of: ${Object.values(CONSTANT_ENUM.PAYMENT_METHODS).join(', ')}`
        }),
        digitalTransactionId: Joi.string().max(500).optional().allow('').when('paymentMethod', {
            is: Joi.string().valid('bank_transfer', 'online_payment', 'digital'),
            then: Joi.string().required().messages({
                'any.required': 'Digital transaction ID is required for digital payment methods'
            }),
            otherwise: Joi.string().optional().allow('')
        }).messages({
            'string.base': 'Digital transaction ID must be a string',
            'string.max': 'Digital transaction ID cannot exceed 500 characters'
        }),
        paymentMethodDetails: Joi.string().max(500).optional().allow('').messages({
            'string.base': 'Payment method details must be a string',
            'string.max': 'Payment method details cannot exceed 500 characters'
        }),
        media: Joi.string().max(500).optional().allow('').messages({
            'string.base': 'Media must be a string',
            'string.max': 'Media cannot exceed 500 characters'
        }),
        notes: Joi.string().max(500).optional().allow('').messages({
            'string.base': 'Notes must be a string',
            'string.max': 'Notes cannot exceed 500 characters'
        }),
        cashAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Cash amount must be a number',
            'number.min': 'Cash amount cannot be negative'
        }),
        digitalAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Digital amount must be a number',
            'number.min': 'Digital amount cannot be negative'
        })
    })
};

// Schema for making supplier payment
const makeSupplierPayment = {
    body: Joi.object().keys({
        supplierId: Joi.string().required().messages({
            'any.required': 'Supplier ID is required',
            'string.base': 'Supplier ID must be a string'
        }),
        purchaseId: Joi.string().required().messages({
            'any.required': 'Purchase ID is required',
            'string.base': 'Purchase ID must be a string'
        }),
        paymentMode: Joi.string().valid('manual', 'system').required().messages({
            'any.required': 'Payment mode is required',
            'any.only': 'Payment mode must be either manual or system'
        }),
        selectedItems: Joi.array().items(
            Joi.object().keys({
                stockId: Joi.string().required().messages({
                    'any.required': 'Stock ID is required',
                    'string.base': 'Stock ID must be a string'
                }),
                amount: Joi.number().positive().required().messages({
                    'any.required': 'Amount is required',
                    'number.base': 'Amount must be a number',
                    'number.positive': 'Amount must be positive'
                })
            })
        ).when('paymentMode', {
            is: 'manual',
            then: Joi.array().min(1).required().messages({
                'array.min': 'At least one item must be selected for manual payment mode',
                'any.required': 'Selected items are required for manual payment mode'
            }),
            otherwise: Joi.array().optional()
        }        ),
        paymentAmount: Joi.number().positive().required().messages({
            'any.required': 'Payment amount is required',
            'number.base': 'Payment amount must be a number',
            'number.positive': 'Payment amount must be positive'
        }),
        paymentMethod: Joi.string().valid(...Object.values(CONSTANT_ENUM.PAYMENT_METHODS)).required().messages({
            'any.required': 'Payment method is required',
            'any.only': `Payment method must be one of: ${Object.values(CONSTANT_ENUM.PAYMENT_METHODS).join(', ')}`
        }),
        digitalTransactionId: Joi.string().max(500).optional().allow('').messages({
            'string.base': 'Digital transaction ID must be a string',
            'string.max': 'Digital transaction ID cannot exceed 500 characters'
        }),
        paymentMethodDetails: Joi.string().max(500).optional().allow('').messages({
            'string.base': 'Payment method details must be a string',
            'string.max': 'Payment method details cannot exceed 500 characters'
        }),
        media: Joi.string().max(500).optional().allow('').messages({
            'string.base': 'Media must be a string',
            'string.max': 'Media cannot exceed 500 characters'
        }),
        notes: Joi.string().max(500).optional().allow('').messages({
            'string.base': 'Notes must be a string',
            'string.max': 'Notes cannot exceed 500 characters'
        }),
        cashAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Cash amount must be a number',
            'number.min': 'Cash amount cannot be negative'
        }),
        digitalAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Digital amount must be a number',
            'number.min': 'Digital amount cannot be negative'
        })
    })
};

// Schema for getting pending payments
const getPendingPayments = {
    params: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Supplier ID is required',
            'string.base': 'Supplier ID must be a string'
        })
    }),
    query: Joi.object().keys({
        limit: Joi.number().integer().min(1).max(100).optional().messages({
            'number.base': 'Limit must be a number',
            'number.integer': 'Limit must be an integer',
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit cannot exceed 100'
        }),
        page: Joi.number().integer().min(1).optional().messages({
            'number.base': 'Page must be a number',
            'number.integer': 'Page must be an integer',
            'number.min': 'Page must be at least 1'
        })
    })
};

// Schema for getting available credits
const getAvailableCredits = {
    params: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Supplier ID is required',
            'string.base': 'Supplier ID must be a string'
        })
    })
};

// Schema for applying credit to purchase
const applyCreditToPurchase = {
    body: Joi.object().keys({
        creditId: Joi.string().required().messages({
            'any.required': 'Credit ID is required',
            'string.base': 'Credit ID must be a string'
        }),
        purchaseId: Joi.string().required().messages({
            'any.required': 'Purchase ID is required',
            'string.base': 'Purchase ID must be a string'
        }),
        amountToApply: Joi.number().positive().required().messages({
            'any.required': 'Amount to apply is required',
            'number.base': 'Amount to apply must be a number',
            'number.positive': 'Amount to apply must be positive'
        })
    })
};

// Schema for getting purchase items
const getPurchaseItems = {
    params: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Purchase ID is required',
            'string.base': 'Purchase ID must be a string'
        })
    })
};

module.exports = {
    getAllSuppliersPaymentSummary,
    getSupplierPaymentSummary,
    getSupplierPaymentHistory,
    getSupplierStatementLedger,
    getSuppliersWithOutstandingBalances,
    makeSupplierPayment,
    paySupplierOpeningBalance,
    getPendingPayments,
    getAvailableCredits,
    applyCreditToPurchase,
    getPurchaseItems
};
