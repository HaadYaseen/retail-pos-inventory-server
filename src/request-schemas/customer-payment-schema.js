const { Joi, Segments } = require('celebrate');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const getAllCustomersPaymentSummary = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.QUERY]: Joi.object().keys({
        search: Joi.string().optional().allow('').messages({
            'string.base': 'Search must be a string'
        }),
        status: Joi.string().valid('active', 'inactive', 'all').optional().messages({
            'any.only': 'Status must be either active, inactive, or all'
        }),
        balanceType: Joi.string().valid('all', 'credit', 'debt', 'balanced', 'outstanding').optional().messages({
            'any.only': 'Balance type must be one of: all, credit, debt, balanced, outstanding'
        }),
        sortBy: Joi.string().valid('name', 'netBalance', 'totalSales', 'totalRemaining').optional().messages({
            'any.only': 'Sort by must be one of: name, netBalance, totalSales, totalRemaining'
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

const getCustomerPaymentSummary = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Customer ID is required',
            'string.base': 'Customer ID must be a string'
        })
    })
};

const getCustomerPaymentHistory = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Customer ID is required',
            'string.base': 'Customer ID must be a string'
        })
    }),
    [Segments.QUERY]: Joi.object().keys({
        startDate: Joi.date().iso().optional().messages({
            'date.base': 'Start date must be a valid date',
            'date.format': 'Start date must be in ISO format'
        }),
        endDate: Joi.date().iso().optional().messages({
            'date.base': 'End date must be a valid date',
            'date.format': 'End date must be in ISO format'
        }),
        type: Joi.string()
            .valid('all', 'payment', 'credit_applied', 'opening_settlement')
            .optional()
            .messages({
                'any.only': 'Type must be one of: all, payment, credit_applied, opening_settlement'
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

const getCustomersWithOutstandingBalances = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.QUERY]: Joi.object().keys({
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

const payCustomerOpeningBalance = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.BODY]: Joi.object().keys({
        customerId: Joi.string().required().messages({
            'any.required': 'Customer ID is required',
            'string.base': 'Customer ID must be a string'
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
        cashAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Cash amount must be a number'
        }),
        digitalAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Digital amount must be a number'
        }),
        digitalTransactionId: Joi.string().max(500).optional().allow('').when('paymentMethod', {
            is: Joi.string().valid('bank_transfer', 'online_payment', 'digital'),
            then: Joi.string().required().messages({
                'any.required': 'Digital transaction ID is required for digital payments'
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
        })
    })
};

const makeCustomerPayment = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.BODY]: Joi.object().keys({
        customerId: Joi.string().required().messages({
            'any.required': 'Customer ID is required',
            'string.base': 'Customer ID must be a string'
        }),
        saleId: Joi.string().required().messages({
            'any.required': 'Sale ID is required',
            'string.base': 'Sale ID must be a string'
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
        cashAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Cash amount must be a number'
        }),
        digitalAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Digital amount must be a number'
        }),
        digitalTransactionId: Joi.string().max(500).optional().allow('').when('paymentMethod', {
            is: Joi.string().valid('bank_transfer', 'online_payment', 'digital'),
            then: Joi.string().required().messages({
                'any.required': 'Digital transaction ID is required for digital payments'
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
        })
    })
};

const getPendingPayments = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Customer ID is required',
            'string.base': 'Customer ID must be a string'
        })
    }),
    [Segments.QUERY]: Joi.object().keys({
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

const getAvailableCredits = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Customer ID is required',
            'string.base': 'Customer ID must be a string'
        })
    })
};

const applyCreditToSale = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.BODY]: Joi.object().keys({
        creditId: Joi.string().required().messages({
            'any.required': 'Credit ID is required',
            'string.base': 'Credit ID must be a string'
        }),
        saleId: Joi.string().required().messages({
            'any.required': 'Sale ID is required',
            'string.base': 'Sale ID must be a string'
        }),
        amountToApply: Joi.number().positive().required().messages({
            'any.required': 'Amount to apply is required',
            'number.base': 'Amount to apply must be a number',
            'number.positive': 'Amount to apply must be positive'
        })
    })
};

const getSaleItems = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Sale ID is required',
            'string.base': 'Sale ID must be a string'
        })
    })
};

const getCustomerPaymentBySale = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Sale ID is required',
            'string.base': 'Sale ID must be a string'
        })
    })
};

const getCustomerSales = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Customer ID is required',
            'string.base': 'Customer ID must be a string'
        })
    }),
    [Segments.QUERY]: Joi.object().keys({
        status: Joi.string().valid('all', 'paid', 'partially_paid', 'unpaid').optional().messages({
            'any.only': 'Status must be one of: all, paid, partially_paid, unpaid'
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

const getCustomerPaymentDetails = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Payment ID is required',
            'string.base': 'Payment ID must be a string'
        })
    })
};

const getCustomerStatementLedger = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Customer ID is required',
            'string.base': 'Customer ID must be a string'
        })
    }),
    [Segments.QUERY]: Joi.object().keys({
        from: Joi.string().optional().allow(''),
        to: Joi.string().optional().allow(''),
        startDate: Joi.string().optional().allow(''),
        endDate: Joi.string().optional().allow(''),
        types: Joi.string().optional().allow('')
    })
};

const CustomerPaymentValidator = {
    getAllCustomersPaymentSummary,
    getCustomerPaymentSummary,
    getCustomerPaymentHistory,
    getCustomersWithOutstandingBalances,
    makeCustomerPayment,
    payCustomerOpeningBalance,
    getPendingPayments,
    getAvailableCredits,
    applyCreditToSale,
    getSaleItems,
    getCustomerPaymentBySale,
    getCustomerSales,
    getCustomerPaymentDetails,
    getCustomerStatementLedger
};

module.exports = CustomerPaymentValidator;