const { Joi, Segments } = require('celebrate');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const PAYMENT_STATUS_VALUES = Object.values(CONSTANT_ENUM.PAYMENT_STATUS);

const getCustomerAccountingLedger = {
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

const getAllCustomersAccountingLedger = {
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

const getSalesAccountingData = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.QUERY]: Joi.object().keys({
        startDate: Joi.date().iso().optional().messages({
            'date.base': 'Start date must be a valid date',
            'date.format': 'Start date must be in ISO format'
        }),
        endDate: Joi.date().iso().optional().messages({
            'date.base': 'End date must be a valid date',
            'date.format': 'End date must be in ISO format'
        }),
        customerId: Joi.string().optional().messages({
            'string.base': 'Customer ID must be a string'
        }),
        limit: Joi.number().integer().min(1).max(100).optional().default(50).messages({
            'number.base': 'Limit must be a number',
            'number.integer': 'Limit must be an integer',
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit cannot exceed 100'
        }),
        page: Joi.number().integer().min(1).optional().default(1).messages({
            'number.base': 'Page must be a number',
            'number.integer': 'Page must be an integer',
            'number.min': 'Page must be at least 1'
        }),
        paymentStatus: Joi.string()
            .valid(...PAYMENT_STATUS_VALUES, 'all')
            .optional()
            .default('all')
            .allow('', null)
            .messages({
                'any.only': `Payment status must be one of: ${PAYMENT_STATUS_VALUES.join(', ')}, all`
            })
    })
};

const getInventoryAccountingSummary = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.QUERY]: Joi.object().keys({
        startDate: Joi.date().iso().optional().messages({
            'date.base': 'Start date must be a valid date',
            'date.format': 'Start date must be in ISO format'
        }),
        endDate: Joi.date().iso().optional().messages({
            'date.base': 'End date must be a valid date',
            'date.format': 'End date must be in ISO format'
        }),
        locationType: Joi.string().valid('branch', 'warehouse').optional().messages({
            'any.only': 'Location type must be either branch or warehouse'
        }),
        locationId: Joi.string().optional().messages({
            'string.base': 'Location ID must be a string'
        })
    })
};

const getAccountsReceivableAging = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.QUERY]: Joi.object().keys({
        asOfDate: Joi.date().iso().optional().messages({
            'date.base': 'As of date must be a valid date',
            'date.format': 'As of date must be in ISO format'
        })
    })
};

const getSaleJournalEntries = {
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

const CustomerAccountingValidator = {
    getCustomerAccountingLedger,
    getAllCustomersAccountingLedger,
    getSalesAccountingData,
    getInventoryAccountingSummary,
    getAccountsReceivableAging,
    getSaleJournalEntries
};

module.exports = CustomerAccountingValidator;

