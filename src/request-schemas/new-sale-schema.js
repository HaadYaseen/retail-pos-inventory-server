const { Joi, Segments } = require('celebrate');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const objectIdPattern = /^[0-9a-fA-F]{24}$/;
const PAYMENT_STATUS_VALUES = Object.values(CONSTANT_ENUM.PAYMENT_STATUS);

const saleParams = {
    id: Joi.string().regex(objectIdPattern).required().messages({
        'string.pattern.base': 'Invalid Sale ID',
        'any.required': 'Sale ID is required'
    })
};

const paginationQuery = {
    page: Joi.number().min(1).default(1).required().messages({ 'number.min': 'Page must be ≥1', 'number.required': 'Page is required' }),
    limit: Joi.number().min(1).max(100).default(200).required().messages({
        'number.min': 'Limit must be ≥1',
        'number.max': 'Limit must be ≤100',
        'number.required': 'Limit is required'
    })
};

const createSale = {
    [Segments.BODY]: Joi.object().keys({
        saleSource: Joi.string().valid('branch', 'warehouse').required().messages({
            'any.only': 'Sale source must be either branch or warehouse',
            'any.required': 'Sale source is required'
        }),
        sourceId: Joi.string().regex(objectIdPattern).required().messages({
            'any.required': 'Source ID is required',
            'string.pattern.base': 'Invalid Source ID format'
        }),
        user: Joi.string().regex(objectIdPattern).required().messages({
            'any.required': 'User ID is required',
            'string.pattern.base': 'Invalid User ID format'
        }),
        isNewCustomer: Joi.boolean().required().messages({
            'any.required': 'New customer status is required'
        }),
        discount: Joi.number().min(0).default(0).messages({
            'number.min': 'Discount cannot be negative'
        }),
        customer: Joi.when('isNewCustomer', {
            is: false,
            then: Joi.string().regex(objectIdPattern).required().messages({
                'any.required': 'Customer ID is required when not creating new',
                'string.pattern.base': 'Invalid Customer ID format'
            }),
            otherwise: Joi.forbidden()
        }),
        customerData: Joi.when('isNewCustomer', {
            is: true,
            then: Joi.object({
                name: Joi.string().required().max(100).messages({
                    'any.required': 'Customer name is required',
                    'string.max': 'Customer name must be ≤100 characters'
                }),
                phone: Joi.string().required().max(15).messages({
                    'any.required': 'Customer phone is required',
                    'string.max': 'Phone must be ≤15 characters'
                }),
                openingBalance: Joi.number().optional().messages({
                    'number.base': 'Opening balance must be a number'
                })
                // email: Joi.string()
                //     .email()
                //     .max(100)
                //     .optional()
                //     .messages({
                //         'string.email': 'Valid email required',
                //         'string.max': 'Email must be ≤100 characters'
                //     })
            }).required(),
            otherwise: Joi.forbidden()
        }),
        favExtraDiscount: Joi.number().min(0).default(0).messages({
            'number.min': 'Extra discount cannot be negative'
        }),
        isFavCustomer: Joi.boolean().required().messages({
            'any.required': 'Favorite customer status is required'
        }),
        isNewSalesman: Joi.boolean().required().messages({
            'any.required': 'New salesman status is required'
        }),
        discount: Joi.number().min(0).default(0).messages({
            'number.min': 'Discount cannot be negative'
        }),
        salesman: Joi.when('isNewSalesman', {
            is: false,
            then: Joi.string().regex(objectIdPattern).required().messages({
                'any.required': 'Salesman ID required when not creating new',
                'string.pattern.base': 'Invalid Salesman ID format'
            }),
            otherwise: Joi.forbidden()
        }),
        salesmanData: Joi.when('isNewSalesman', {
            is: true,
            then: Joi.object({
                name: Joi.string().required().max(100).messages({
                    'any.required': 'Salesman name is required',
                    'string.max': 'Name must be ≤100 characters'
                }),
                phone: Joi.string().required().max(15).messages({
                    'any.required': 'Salesman phone is required',
                    'string.max': 'Phone must be ≤15 characters'
                })
                // email: Joi.string()
                //     .email()
                //     .max(100)
                //     .optional()
                //     .messages({
                //         'string.email': 'Valid email required',
                //         'string.max': 'Email must be ≤100 characters'
                //     })
            }).required(),
            otherwise: Joi.forbidden()
        }),
        saleDate: Joi.date().required().messages({
            'any.required': 'Sale date is required',
            'date.base': 'Invalid date format'
        }),
        saleLines: Joi.array()
            .items(
                Joi.object({
                    variant: Joi.string().regex(objectIdPattern).required().messages({
                        'any.required': 'Variant/Product ID is required',
                        'string.pattern.base': 'Invalid Variant/Product ID'
                    }),
                    quantity: Joi.number().min(1).required().messages({
                        'any.required': 'Quantity is required',
                        'number.min': 'Quantity must be ≥1'
                    }),
                    price: Joi.number().min(0).required().messages({
                        'any.required': 'Price is required',
                        'number.min': 'Price cannot be negative'
                    }),
                    discount: Joi.number().min(0).default(0).messages({
                        'number.min': 'Discount cannot be negative'
                    })
                })
            )
            .min(1)
            .required()
            .messages({
                'any.required': 'Sale lines are required',
                'array.min': 'At least one sale line required'
            }),
        // discount: Joi.number().min(0).default(0).messages({
        //     'number.min': 'Discount cannot be negative'
        // }),
        paidAmount: Joi.number().min(0).required().messages({
            'any.required': 'Cash received is required',
            'number.min': 'Cash received cannot be negative'
        }),
        grandTotal: Joi.number().min(0).required().messages({
            'any.required': 'Grand total is required',
            'number.min': 'Grand total cannot be negative'
        }),
        subTotal: Joi.number().min(0).required().messages({
            'any.required': 'Subtotal is required',
            'number.min': 'Subtotal cannot be negative'
        }),
        gstEnabled: Joi.boolean().default(true).messages({
            'boolean.base': 'GST enabled must be a boolean'
        }),
        createCredit: Joi.boolean().required().messages({
            'boolean.base': 'Create credit must be a boolean',
            'any.required': 'Create credit is required'
        }),
        useCreditsForRemaining: Joi.boolean().default(false).messages({
            'boolean.base': 'Use credits for remaining must be a boolean'
        }),
        otherCharges: Joi.array()
            .items(
                Joi.object({
                    name: Joi.string().max(120).required(),
                    amount: Joi.number().min(0).required()
                })
            )
            .default([]),
        cashPaidAmount: Joi.number().min(0).optional(),
        digitalPaidAmount: Joi.number().min(0).optional(),
        paymentMethod: Joi.string().valid('cash', 'digital', 'mixed').default('cash').messages({
            'any.only': 'Payment method must be cash, digital, or mixed',
            'string.base': 'Payment method must be a string'
        }),
        digitalPaymentMethod: Joi.string().max(200).optional().allow('').messages({
            'string.base': 'Digital payment method must be a string'
        }),
        transactionId: Joi.string().optional().allow('').messages({
            'string.base': 'Transaction ID must be a string'
        }),
        media: Joi.string().max(500).optional().allow('').messages({
            'string.base': 'Media must be a string'
        })
    })
};

const updateSale = {
    [Segments.PARAMS]: Joi.object().keys(saleParams),
    [Segments.BODY]: Joi.object()
        .keys({
            saleLines: Joi.array()
                .items(
                    Joi.object({
                        variant: Joi.string().regex(objectIdPattern).required().messages({
                            'any.required': 'Variant/Product ID is required',
                            'string.pattern.base': 'Invalid Variant/Product ID'
                        }),
                        quantity: Joi.number().min(0).required().messages({
                            'any.required': 'Quantity is required',
                            'number.min': 'Quantity must be ≥0'
                        }),
                        price: Joi.number().min(0).required().messages({
                            'any.required': 'Price is required',
                            'number.min': 'Price cannot be negative'
                        }),
                        discount: Joi.number().min(0).max(100).default(0).messages({
                            'number.min': 'Discount cannot be negative',
                            'number.max': 'Discount cannot exceed 100%'
                        })
                    })
                )
                .min(0) // Allow empty arrays for complete returns
                .required()
                .messages({
                    'any.required': 'Sale lines are required',
                    'array.min': 'Sale lines cannot be negative'
                }),
            discount: Joi.number().min(0).max(100).default(0).messages({
                'number.min': 'Discount cannot be negative',
                'number.max': 'Discount cannot exceed 100%'
            }),
            favExtraDiscount: Joi.number().min(0).max(100).default(0).messages({
                'number.min': 'Extra discount cannot be negative',
                'number.max': 'Extra discount cannot exceed 100%'
            }),
            gstEnabled: Joi.boolean().default(true).messages({
                'boolean.base': 'GST enabled must be a boolean'
            }),
            updateReason: Joi.string().max(500).default('Sale correction/update').messages({
                'string.max': 'Update reason must be ≤500 characters',
                'string.base': 'Update reason must be a string'
            }),
            // Payment parameters
            paidAmount: Joi.number().min(0).default(0).messages({
                'number.min': 'Paid amount cannot be negative',
                'number.base': 'Paid amount must be a number'
            }),
            otherCharges: Joi.array()
                .items(
                    Joi.object({
                        name: Joi.string().max(120).required(),
                        amount: Joi.number().min(0).required()
                    })
                )
                .optional(),
            cashPaidAmount: Joi.number().min(0).optional(),
            digitalPaidAmount: Joi.number().min(0).optional(),
            paymentMethod: Joi.string().valid('cash', 'digital', 'mixed').default('cash').messages({
                'any.only': 'Payment method must be cash, digital, or mixed',
                'string.base': 'Payment method must be a string'
            }),
            digitalPaymentMethod: Joi.string().max(200).optional().allow(''),
            transactionId: Joi.string().optional().allow('').messages({
                'string.base': 'Transaction ID must be a string'
            }),
            media: Joi.string().optional().allow('').messages({
                'string.base': 'Media must be a string'
            }),
            createCredit: Joi.boolean().default(false).messages({
                'boolean.base': 'Create credit must be a boolean'
            }),
            customerRefund: Joi.object({
                amount: Joi.number().min(0).default(0),
                paymentMethod: Joi.string().valid('cash', 'digital', 'mixed').default('cash'),
                cashPaidAmount: Joi.number().min(0).optional(),
                digitalPaidAmount: Joi.number().min(0).optional(),
                digitalPaymentMethod: Joi.string().max(200).optional().allow(''),
                transactionId: Joi.string().optional().allow(''),
                media: Joi.string().optional().allow('')
            })
                .optional()
                .allow(null),
            useCreditsForRemaining: Joi.boolean().default(false).messages({
                'boolean.base': 'Use credits for remaining must be a boolean'
            }),
            // Optional fields for future enhancements
            notes: Joi.string().max(1000).optional().allow('').messages({
                'string.max': 'Notes must be ≤1000 characters'
            }),
            tags: Joi.array().items(Joi.string().max(50)).optional().messages({
                'array.base': 'Tags must be an array of strings'
            })
        })
        .min(1) // Ensure at least one field is provided for update
};

const deleteSale = {
    [Segments.PARAMS]: Joi.object().keys(saleParams)
};

const getSale = {
    [Segments.PARAMS]: Joi.object().keys(saleParams)
};

const getAllSales = {
    [Segments.QUERY]: Joi.object().keys({
        limit: Joi.number().min(1).max(100).optional().default(50).messages({
            'number.base': 'Limit must be a number',
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit cannot exceed 100'
        }),
        page: Joi.number().min(1).optional().default(1).messages({
            'number.base': 'Page must be a number',
            'number.min': 'Page must be at least 1'
        }),
        paymentStatus: Joi.string()
            .valid(...PAYMENT_STATUS_VALUES, 'all')
            .optional()
            .default('all')
            .allow('', null)
            .messages({
                'any.only': `Payment status must be one of: ${PAYMENT_STATUS_VALUES.join(', ')}, all`
            }),
        branch: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid Branch ID format',
            'string.length': 'Branch ID must be 24 characters'
        }),
        warehouse: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid Warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        timeFrame: Joi.string().valid('today', 'weekly', 'monthly', 'annual', 'custom').optional().messages({
            'any.only': 'Time frame must be one of today, weekly, monthly, annual, custom'
        }),
        startDate: Joi.string()
            .pattern(/^\d{4}-\d{2}-\d{2}$/)
            .allow(null, '')
            .optional()
            .messages({ 
                'string.pattern.base': 'Start date must be in YYYY-MM-DD format' 
            }),
        endDate: Joi.string()
            .pattern(/^\d{4}-\d{2}-\d{2}$/)
            .allow(null, '')
            .optional()
            .messages({ 
                'string.pattern.base': 'End date must be in YYYY-MM-DD format' 
            }),
        // Search parameters
        search: Joi.string().max(100).optional().allow('').messages({
            'string.max': 'Search term must be ≤100 characters'
        }),
        searchBy: Joi.string().valid('customSaleId', 'customer', 'salesman', 'saleDate', 'all').optional().messages({
            'any.only': 'Search by must be one of customSaleId, customer, salesman, saleDate, all'
        }),
        // Specific search fields
        customSaleId: Joi.string().max(8).optional().allow('').messages({
            'string.max': 'Custom Sale ID must be ≤8 characters'
        }),
        customerName: Joi.string().max(100).optional().allow('').messages({
            'string.max': 'Customer name must be ≤100 characters'
        }),
        customerPhone: Joi.string().max(15).optional().allow('').messages({
            'string.max': 'Customer phone must be ≤15 characters'
        }),
        salesmanName: Joi.string().max(100).optional().allow('').messages({
            'string.max': 'Salesman name must be ≤100 characters'
        }),
        salesmanPhone: Joi.string().max(15).optional().allow('').messages({
            'string.max': 'Salesman phone must be ≤15 characters'
        }),
        // Sorting
        sortBy: Joi.string().valid('createdAt', 'customSaleId', 'grandTotal', 'subTotal', 'totalPaidAmount', 'paymentStatus', 'customer.name', 'salesman.name', 'branch.name', 'warehouse.name').optional().messages({
            'any.only': 'Sort by must be one of createdAt, customSaleId, grandTotal, subTotal, totalPaidAmount, paymentStatus, customer.name, salesman.name, branch.name, warehouse.name'
        }),
        sortOrder: Joi.string().valid('asc', 'desc').optional().messages({
            'any.only': 'Sort order must be asc or desc'
        })
    })
};

// const getAllSales = {
//     [Segments.QUERY]: Joi.object().keys({
//         limit: Joi.number().min(1).max(100).default(10).messages({
//             'number.base': 'Limit must be a number',
//             'number.min': 'Limit must be at least 1',
//             'number.max': 'Limit cannot exceed 100'
//         }),
//         page: Joi.number().min(1).default(1).messages({
//             'number.base': 'Page must be a number',
//             'number.min': 'Page must be at least 1'
//         }),
//         branch: Joi.string().hex().length(24).optional().messages({
//             'string.hex': 'Invalid Branch ID format',
//             'string.length': 'Branch ID must be 24 characters'
//         }),
//         timeFrame: Joi.string().valid('today', 'weekly', 'monthly', 'annual').optional().messages({
//             'any.only': 'Time frame must be one of today, weekly, monthly, annual'
//         })
//     })
// };

const getSalesByFilter = {
    [Segments.QUERY]: Joi.object()
        .keys({
            ...paginationQuery,
            branch: Joi.string().hex().length(24).optional().messages({
                'string.hex': 'Invalid Branch ID format',
                'string.length': 'Branch ID must be 24 characters'
            }),
            warehouse: Joi.string().hex().length(24).optional().messages({
                'string.hex': 'Invalid Warehouse ID format',
                'string.length': 'Warehouse ID must be 24 characters'
            }),
            startDate: Joi.string()
                .pattern(/^\d{4}-\d{2}-\d{2}$/)
                .allow(null, '')
                .optional()
                .messages({ 'string.pattern.base': 'Start date must be in YYYY-MM-DD format' }),
            endDate: Joi.string()
                .pattern(/^\d{4}-\d{2}-\d{2}$/)
                .allow(null, '')
                .optional()
                .messages({ 'string.pattern.base': 'End date must be in YYYY-MM-DD format' }),
            // Search parameters
            search: Joi.string().max(100).optional().allow('').messages({
                'string.max': 'Search term must be ≤100 characters'
            }),
            searchBy: Joi.string().valid('customSaleId', 'customer', 'salesman', 'saleDate', 'all').optional().messages({
                'any.only': 'Search by must be one of customSaleId, customer, salesman, saleDate, all'
            }),
            // Specific search fields
            customSaleId: Joi.string().max(8).optional().allow('').messages({
                'string.max': 'Custom Sale ID must be ≤8 characters'
            }),
            customerName: Joi.string().max(100).optional().allow('').messages({
                'string.max': 'Customer name must be ≤100 characters'
            }),
            customerPhone: Joi.string().max(15).optional().allow('').messages({
                'string.max': 'Customer phone must be ≤15 characters'
            }),
            salesmanName: Joi.string().max(100).optional().allow('').messages({
                'string.max': 'Salesman name must be ≤100 characters'
            }),
            salesmanPhone: Joi.string().max(15).optional().allow('').messages({
                'string.max': 'Salesman phone must be ≤15 characters'
            }),
            // Sorting
            sortBy: Joi.string().valid('createdAt', 'customSaleId', 'grandTotal', 'subTotal', 'totalPaidAmount', 'paymentStatus', 'customer.name', 'salesman.name', 'branch.name', 'warehouse.name').optional().messages({
                'any.only': 'Sort by must be one of createdAt, customSaleId, grandTotal, subTotal, totalPaidAmount, paymentStatus, customer.name, salesman.name, branch.name, warehouse.name'
            }),
            sortOrder: Joi.string().valid('asc', 'desc').optional().messages({
                'any.only': 'Sort order must be asc or desc'
            })
        })
};

module.exports = {
    createSale,
    updateSale,
    deleteSale,
    getAllSales,
    getSale,
    getSalesByFilter
};
