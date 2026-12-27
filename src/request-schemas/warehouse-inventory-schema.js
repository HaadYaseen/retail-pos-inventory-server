const { Joi, Segments } = require('celebrate');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

// Pagination query schema
const paginationQuery = {
    page: Joi.number().min(1).default(1).required().messages({ 
        'number.min': 'Page must be ≥1', 
        'number.required': 'Page is required' 
    }),
    limit: Joi.number().min(1).max(100).default(10).required().messages({
        'number.min': 'Limit must be ≥1',
        'number.max': 'Limit must be ≤100',
        'number.required': 'Limit is required'
    })
};

const createSingleWarehouseInventory = {
    [Segments.BODY]: Joi.object().keys({
        warehouse: Joi.string().hex().length(24).required().messages({
            'any.required': 'Warehouse ID is required',
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        barcode: Joi.string().hex().length(24).required().messages({
            'any.required': 'Barcode ID is required',
            'string.hex': 'Invalid barcode ID format',
            'string.length': 'Barcode ID must be 24 characters'
        }),
        quantity: Joi.number().min(1).required().messages({
            'any.required': 'Quantity is required',
            'number.min': 'Quantity must be at least 1',
            'number.base': 'Quantity must be a number'
        }),
        supplier: Joi.string().hex().length(24).required().messages({
            'any.required': 'Supplier ID is required',
            'string.hex': 'Invalid supplier ID format',
            'string.length': 'Supplier ID must be 24 characters'
        }),
        price: Joi.number().min(0).required().messages({
            'any.required': 'Price is required',
            'number.min': 'Price cannot be negative',
            'number.base': 'Price must be a number'
        }),
        pricePaidAtMoment: Joi.number().min(0).required().messages({
            'any.required': 'Amount paid is required',
            'number.min': 'Amount paid cannot be negative',
            'number.base': 'Amount paid must be a number'
        }),
        applyCredits: Joi.boolean().optional().messages({
            'boolean.base': 'Apply credits must be a boolean'
        }),
        purchaseDate: Joi.date().iso().required().messages({
            'any.required': 'Purchase date is required',
            'date.base': 'Purchase date must be a valid date',
            'date.format': 'Purchase date must be in ISO format'
        }),
        dueDate: Joi.date().iso().optional().allow(null).messages({
            'date.base': 'Due date must be a valid date',
            'date.format': 'Due date must be in ISO format'
        }),
        notes: Joi.string().optional().allow('').messages({
            'string.base': 'Notes must be a string'
        }),
        paymentMethod: Joi.string().valid(...Object.values(CONSTANT_ENUM.PAYMENT_METHODS)).optional().allow('').messages({
            'string.base': 'Payment method must be a string',
            'any.only': 'Invalid payment method'
        }),
        transactionId: Joi.string().optional().allow('').messages({
            'string.base': 'Transaction ID must be a string'
        }),
        customPaymentMethod: Joi.string().optional().allow('').messages({
            'string.base': 'Custom payment method must be a string'
        }),
        media: Joi.string().optional().allow('').messages({
            'string.base': 'Media must be a string'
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

const createBulkWarehouseInventory = {
    [Segments.BODY]: Joi.object().keys({
        warehouse: Joi.string().hex().length(24).required().messages({
            'any.required': 'Warehouse ID is required',
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        useSameSupplier: Joi.boolean().required().messages({
            'any.required': 'Use same supplier flag is required',
            'boolean.base': 'Use same supplier must be a boolean'
        }),
        sameSupplier: Joi.string().hex().length(24).when('useSameSupplier', {
            is: true,
            then: Joi.required().messages({
                'any.required': 'Supplier ID is required when using same supplier',
                'string.hex': 'Invalid supplier ID format',
                'string.length': 'Supplier ID must be 24 characters'
            }),
            otherwise: Joi.optional()
        }),
        items: Joi.array().items(
            Joi.object().keys({
                barcode: Joi.string().hex().length(24).required().messages({
                    'any.required': 'Barcode ID is required',
                    'string.hex': 'Invalid barcode ID format',
                    'string.length': 'Barcode ID must be 24 characters'
                }),
                quantity: Joi.number().min(1).required().messages({
                    'any.required': 'Quantity is required',
                    'number.min': 'Quantity must be at least 1',
                    'number.base': 'Quantity must be a number'
                }),
                price: Joi.number().min(0).required().messages({
                    'any.required': 'Price is required',
                    'number.min': 'Price cannot be negative',
                    'number.base': 'Price must be a number'
                }),
                supplier: Joi.string().hex().length(24).when('useSameSupplier', {
                    is: false,
                    then: Joi.required().messages({
                        'any.required': 'Supplier ID is required when not using same supplier',
                        'string.hex': 'Invalid supplier ID format',
                        'string.length': 'Supplier ID must be 24 characters'
                    }),
                    otherwise: Joi.optional()
                }),
                pricePaidAtMoment: Joi.number().min(0).required().messages({
                    'any.required': 'Price paid at moment is required',
                    'number.min': 'Price paid at moment cannot be negative',
                    'number.base': 'Price paid at moment must be a number'
                }),

                purchaseDate: Joi.date().iso().required().messages({
                    'any.required': 'Purchase date is required',
                    'date.base': 'Purchase date must be a valid date',
                    'date.format': 'Purchase date must be in ISO format'
                }),
                dueDate: Joi.date().iso().optional().messages({
                    'date.base': 'Due date must be a valid date',
                    'date.format': 'Due date must be in ISO format'
                }),
                notes: Joi.string().allow('').optional()
                ,
                paymentMethod: Joi.string().valid(...Object.values(CONSTANT_ENUM.PAYMENT_METHODS)).optional().allow('').messages({
                    'string.base': 'Payment method must be a string',
                    'any.only': 'Invalid payment method'
                }),
                transactionId: Joi.string().optional().allow('').messages({
                    'string.base': 'Transaction ID must be a string'
                }),
                customPaymentMethod: Joi.string().optional().allow('').messages({
                    'string.base': 'Custom payment method must be a string'
                }),
                media: Joi.string().optional().allow('').messages({
                    'string.base': 'Media must be a string'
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
        ).min(1).max(50).required().messages({
            'any.required': 'Items array is required',
            'array.min': 'At least one item is required',
            'array.max': 'Maximum 50 items allowed'
        })
    })
};


const increaseWarehouseInventory = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Inventory ID is required',
            'string.hex': 'Invalid inventory ID format',
            'string.length': 'Inventory ID must be 24 characters'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        quantity: Joi.number().min(0).required().messages({
            'any.required': 'Quantity is required',
            'number.min': 'Quantity cannot be negative',
            'number.base': 'Quantity must be a number'
        }),
        warehouse: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        barcode: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid inventory ID format',
            'string.length': 'Inventory ID must be 24 characters'
        }),
        supplier: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid supplier ID format',
            'string.length': 'Supplier ID must be 24 characters'
        }),
        purchasePrice: Joi.number().min(0).optional().messages({
            'number.min': 'Purchase price cannot be negative',
            'number.base': 'Purchase price must be a number'
        }),
        price: Joi.number().min(0).optional().messages({
            'number.min': 'Price cannot be negative',
            'number.base': 'Price must be a number'
        }),
        pricePaidAtMoment: Joi.number().min(0).optional().messages({
            'number.min': 'Amount paid cannot be negative',
            'number.base': 'Amount paid must be a number'
        }),
        purchaseDate: Joi.date().iso().optional().messages({
            'date.base': 'Purchase date must be a valid date',
            'date.format': 'Purchase date must be in ISO format'
        }),
        dueDate: Joi.date().iso().optional().allow(null).messages({
            'date.base': 'Due date must be a valid date',
            'date.format': 'Due date must be in ISO format'
        }),
        notes: Joi.string().optional().allow('').messages({
            'string.base': 'Notes must be a string'
        }),
        paymentMethod: Joi.string().valid(...Object.values(CONSTANT_ENUM.PAYMENT_METHODS)).optional().allow('').messages({
            'string.base': 'Payment method must be a string',
            'any.only': 'Invalid payment method'
        }),
        transactionId: Joi.string().optional().allow('').messages({
            'string.base': 'Transaction ID must be a string'
        }),
        customPaymentMethod: Joi.string().optional().allow('').messages({
            'string.base': 'Custom payment method must be a string'
        }),
        cashAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Cash amount must be a number',
            'number.min': 'Cash amount cannot be negative'
        }),
        digitalAmount: Joi.number().min(0).optional().messages({
            'number.base': 'Digital amount must be a number',
            'number.min': 'Digital amount cannot be negative'
        }),
        stockId: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid stock ID format',
            'string.length': 'Stock ID must be 24 characters'
        }),
        inventoryId: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid inventory ID format',
            'string.length': 'Inventory ID must be 24 characters'
        })
    })
};

const updateWarehouseInventory = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Inventory ID is required',
            'string.hex': 'Invalid inventory ID format',
            'string.length': 'Inventory ID must be 24 characters'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        warehouse: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        barcode: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid barcode ID format',
            'string.length': 'Barcode ID must be 24 characters'
        }),
        stockId: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid stock ID format',
            'string.length': 'Stock ID must be 24 characters'
        }),
        quantity: Joi.number().min(0).required().messages({
            'any.required': 'Quantity is required',
            'number.min': 'Quantity cannot be negative',
            'number.base': 'Quantity must be a number'
        }),
        price: Joi.number().min(0).optional().messages({
            'number.min': 'Price cannot be negative',
            'number.base': 'Price must be a number'
        }),
        pricePaidAtMoment: Joi.number().min(0).optional().messages({
            'number.min': 'Amount paid cannot be negative',
            'number.base': 'Amount paid must be a number'
        }),
        supplier: Joi.string().hex().length(24).optional().messages({
            'string.hex': 'Invalid supplier ID format',
            'string.length': 'Supplier ID must be 24 characters'
        }),
        purchasePrice: Joi.number().min(0).optional().messages({
            'number.min': 'Purchase price cannot be negative',
            'number.base': 'Purchase price must be a number'
        }),
        purchaseDate: Joi.date().iso().optional().messages({
            'date.base': 'Purchase date must be a valid date',
            'date.format': 'Purchase date must be in ISO format'
        }),
        dueDate: Joi.date().iso().optional().allow(null).messages({
            'date.base': 'Due date must be a valid date',
            'date.format': 'Due date must be in ISO format'
        }),
        notes: Joi.string().optional().allow('').messages({
            'string.base': 'Notes must be a string'
        }),
        paymentMethod: Joi.string().valid(...Object.values(CONSTANT_ENUM.PAYMENT_METHODS)).optional().allow('').messages({
            'string.base': 'Payment method must be a string',
            'any.only': 'Invalid payment method'
        }),
        transactionId: Joi.string().optional().allow('').messages({
            'string.base': 'Transaction ID must be a string'
        }),
        customPaymentMethod: Joi.string().optional().allow('').messages({
            'string.base': 'Custom payment method must be a string'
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

const deleteWarehouseInventory = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Inventory ID is required',
            'string.hex': 'Invalid inventory ID format',
            'string.length': 'Inventory ID must be 24 characters'
        })
    })
};

const getWarehouseInventory = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Inventory ID is required',
            'string.hex': 'Invalid inventory ID format',
            'string.length': 'Inventory ID must be 24 characters'
        })
    })
};

const getWarehouseInventoriesByWarehouseId = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Warehouse ID is required',
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        })
    })
};

const getAllWarehouseInventories = {
    [Segments.QUERY]: Joi.object().keys({
        limit: Joi.number().optional().messages({
            'number.base': 'Limit must be a number'
        }),
        page: Joi.number().optional().greater(0).messages({
            'number.greater': 'Page must be greater than 0',
            'number.base': 'Page must be a number'
        })
    })
};

const getWarehouseInventoriesByProductVariantBarcode = {
    [Segments.BODY]: Joi.object().keys({
        barcode: Joi.number().integer().min(100000).max(999999).required().messages({
            'number.base': 'Barcode must be a number',
            'number.min': 'Barcode must be exactly 6 digits',
            'number.max': 'Barcode must be exactly 6 digits',
            'any.required': 'Barcode is required'
        })
    })
};

const returnToSupplier = {
    [Segments.BODY]: Joi.object().keys({
        warehouse: Joi.string().hex().length(24).required().messages({
            'any.required': 'Warehouse ID is required',
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        barcode: Joi.string().hex().length(24).required().messages({
            'any.required': 'Barcode ID is required',
            'string.hex': 'Invalid barcode ID format',
            'string.length': 'Barcode ID must be 24 characters'
        }),
        reason: Joi.string().optional().allow('').messages({
            'string.base': 'Reason must be a string'
        }),
        quantity: Joi.number().min(0).required().messages({
            'any.required': 'Quantity is required',
            'number.min': 'Quantity cannot be negative',
            'number.base': 'Quantity must be a number'
        }),
        returnDate: Joi.date().iso().required().messages({
            'any.required': 'Return date is required',
            'date.base': 'Return date must be a valid date',
            'date.format': 'Return date must be in ISO format'
        }),
        returnPrice: Joi.number().min(0).required().messages({
            'any.required': 'Return price is required',
            'number.min': 'Return price cannot be negative',
            'number.base': 'Return price must be a number'
        }),
        stock: Joi.string().hex().length(24).required().messages({
            'any.required': 'Stock ID is required',
            'string.hex': 'Invalid stock ID format',
            'string.length': 'Stock ID must be 24 characters'
        }),
        inventoryId: Joi.string().hex().length(24).required().messages({
            'any.required': 'Inventory ID is required',
            'string.hex': 'Invalid inventory ID format',
            'string.length': 'Inventory ID must be 24 characters'
        })
    })
};

const returnBulkToSupplier = {
    [Segments.BODY]: Joi.object().keys({
        applyCredits: Joi.boolean().optional().messages({
            'boolean.base': 'Apply credits must be a boolean'
        }),
        returns: Joi.array().items(
            Joi.object().keys({
                warehouse: Joi.string().hex().length(24).required().messages({
                    'any.required': 'Warehouse ID is required',
                    'string.hex': 'Invalid warehouse ID format',
                    'string.length': 'Warehouse ID must be 24 characters'
                }),
                barcode: Joi.string().hex().length(24).required().messages({
                    'any.required': 'Barcode ID is required',
                    'string.hex': 'Invalid barcode ID format',
                    'string.length': 'Barcode ID must be 24 characters'
                }),
                reason: Joi.string().optional().allow('').messages({
                    'string.base': 'Reason must be a string'
                }),
                quantity: Joi.number().min(1).required().messages({
                    'any.required': 'Quantity is required',
                    'number.min': 'Quantity must be at least 1',
                    'number.base': 'Quantity must be a number'
                }),
                returnDate: Joi.date().iso().required().messages({
                    'any.required': 'Return date is required',
                    'date.base': 'Return date must be a valid date',
                    'date.format': 'Return date must be in ISO format'
                }),
                returnPrice: Joi.number().min(0).required().messages({
                    'any.required': 'Return price is required',
                    'number.min': 'Return price cannot be negative',
                    'number.base': 'Return price must be a number'
                }),
                stock: Joi.string().hex().length(24).required().messages({
                    'any.required': 'Stock ID is required',
                    'string.hex': 'Invalid stock ID format',
                    'string.length': 'Stock ID must be 24 characters'
                }),
                inventoryId: Joi.string().hex().length(24).required().messages({
                    'any.required': 'Inventory ID is required',
                    'string.hex': 'Invalid inventory ID format',
                    'string.length': 'Inventory ID must be 24 characters'
                })
            })
        ).min(1).max(50).required().messages({
            'any.required': 'Returns array is required',
            'array.min': 'At least one return is required',
            'array.max': 'Maximum 50 returns allowed'
        })
    })
};

// Get paginated warehouse inventories
const getPaginatedWarehouseInventories = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().regex(objectIdPattern).required().messages({
            'string.pattern.base': 'Invalid Warehouse ID',
            'any.required': 'Warehouse ID is required'
        })
    }),
    [Segments.QUERY]: Joi.object().keys({
        ...paginationQuery,
        search: Joi.string().max(100).optional().allow('').messages({
            'string.max': 'Search term must be ≤100 characters'
        }),
        sortBy: Joi.string().valid('createdAt', 'updatedAt', 'quantity', 'barcode.barcodeNumber').optional().messages({
            'any.only': 'Sort by must be one of createdAt, updatedAt, quantity, barcode.barcodeNumber'
        }),
        sortOrder: Joi.string().valid('asc', 'desc').optional().messages({
            'any.only': 'Sort order must be asc or desc'
        })
    })
};

module.exports = {
    createSingleWarehouseInventory,
    createBulkWarehouseInventory,
    increaseWarehouseInventory,
    updateWarehouseInventory,
    deleteWarehouseInventory,
    getWarehouseInventory,
    getWarehouseInventoriesByWarehouseId,
    getAllWarehouseInventories,
    getWarehouseInventoriesByProductVariantBarcode,
    returnToSupplier,
    returnBulkToSupplier,
    getPaginatedWarehouseInventories
};
