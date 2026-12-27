const { Joi, Segments } = require('celebrate');

const getPaginatedCustomers = {
    [Segments.QUERY]: Joi.object().keys({
        page: Joi.number().min(1).default(1).messages({
            'number.min': 'Page must be at least 1',
            'number.base': 'Page must be a number'
        }),
        limit: Joi.number().min(1).max(100).default(10).messages({
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit cannot exceed 100',
            'number.base': 'Limit must be a number'
        }),
        search: Joi.string().max(100).optional().allow('').messages({
            'string.max': 'Search term cannot exceed 100 characters'
        })
    })
};

const getCustomerPurchaseHistory = {
    [Segments.QUERY]: Joi.object().keys({
        page: Joi.number().min(1).default(1).messages({
            'number.min': 'Page must be at least 1',
            'number.base': 'Page must be a number'
        }),
        limit: Joi.number().min(1).max(100).default(10).messages({
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit cannot exceed 100',
            'number.base': 'Limit must be a number'
        }),
        search: Joi.string().max(100).optional().allow('').messages({
            'string.max': 'Search term cannot exceed 100 characters'
        }),
        sortBy: Joi.string().valid('totalSpent', 'totalPurchases', 'lastPurchaseDate', 'name', 'createdAt').default('totalSpent').messages({
            'any.only': 'Sort by must be one of: totalSpent, totalPurchases, lastPurchaseDate, name, createdAt'
        }),
        sortOrder: Joi.string().valid('asc', 'desc').default('desc').messages({
            'any.only': 'Sort order must be either asc or desc'
        })
    })
};

const updateCustomerOpeningBalance = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'string.hex': 'Invalid customer ID format',
            'string.length': 'Customer ID must be 24 characters',
            'any.required': 'Customer ID is required'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        openingBalance: Joi.number().required().messages({
            'any.required': 'Opening balance is required',
            'number.base': 'Opening balance must be a number'
        })
    })
};

const createCustomer = {
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().trim().max(100).required().messages({
            'any.required': 'Customer name is required',
            'string.max': 'Customer name cannot exceed 100 characters'
        }),
        phone: Joi.string().trim().allow('').max(15).optional().messages({
            'string.max': 'Phone cannot exceed 15 characters'
        }),
        openingBalance: Joi.number().default(0).messages({
            'number.base': 'Opening balance must be a number'
        })
    })
};

const updateCustomer = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'string.hex': 'Invalid customer ID format',
            'string.length': 'Customer ID must be 24 characters',
            'any.required': 'Customer ID is required'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().trim().max(100).required().messages({
            'any.required': 'Customer name is required',
            'string.max': 'Customer name cannot exceed 100 characters'
        }),
        phone: Joi.string().trim().allow('').max(15).optional().messages({
            'string.max': 'Phone cannot exceed 15 characters'
        }),
        openingBalance: Joi.number().required().messages({
            'any.required': 'Opening balance is required',
            'number.base': 'Opening balance must be a number'
        })
    })
};

const deleteCustomer = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'string.hex': 'Invalid customer ID format',
            'string.length': 'Customer ID must be 24 characters',
            'any.required': 'Customer ID is required'
        })
    })
};

module.exports = {
    createCustomer,
    updateCustomer,
    deleteCustomer,
    getCustomerPurchaseHistory,
    getPaginatedCustomers,
    updateCustomerOpeningBalance
};
