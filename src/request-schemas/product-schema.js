/* eslint-disable indent */
const { Joi, Segments } = require('celebrate');
// const CONSTANT_ENUM = require('../helpers/constant-enums');

const createProduct = {
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().required().messages({
            'any.required': 'Name is required'
        }),
        description: Joi.string().optional().allow('', null).messages({
            'string.max': 'Description must be at most 500 characters'
        }),
        categories: Joi.array().items(Joi.string().hex().length(24)).optional().allow(null).messages({
            'array.base': 'Main Categories must be an array of category IDs'
        }),
        subcategories: Joi.array().items(Joi.string().hex().length(24)).optional().allow(null).messages({
            'array.base': 'Sub Categories must be an array of subcategory IDs'
        }),
        isStandalone: Joi.boolean().default(false).messages({
            'boolean.base': 'isStandalone must be a boolean'
        }),
        // Standalone product fields - only required when isStandalone is true
        size: Joi.string().max(100).when('isStandalone', {
            is: true,
            then: Joi.optional().allow('', null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Size field is not allowed for products with variants'
            })
        }).messages({
            'string.max': 'Size must not exceed 100 characters'
        }),
        stockSetting: Joi.string().valid('fifo', 'lifo', 'avg').required().messages({
            'any.required': 'Stock setting is required',
            'any.only': 'Stock setting must be one of fifo, lifo, or avg'
        }),
        design: Joi.string().max(100).when('isStandalone', {
            is: true,
            then: Joi.optional().allow('', null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Design field is not allowed for products with variants'
            })
        }).messages({
            'string.max': 'Design must not exceed 100 characters'
        }),
        length: Joi.number().when('isStandalone', {
            is: true,
            then: Joi.optional().allow(null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Length field is not allowed for products with variants'
            })
        }).messages({
            'number.base': 'Length must be a number'
        }),
        purchasePrice: Joi.number().min(0).when('isStandalone', {
            is: true,
            then: Joi.required().messages({
                'any.required': 'Purchase price is required for standalone products'
            }),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Purchase price field is not allowed for products with variants'
            })
        }).messages({
            'number.min': 'Purchase price must be at least 0'
        }),
        salePrice: Joi.number().min(0).when('isStandalone', {
            is: true,
            then: Joi.required().messages({
                'any.required': 'Sale price is required for standalone products'
            }),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Sale price field is not allowed for products with variants'
            })
        }).messages({
            'number.min': 'Sale price must be at least 0'
        }),
        colour: Joi.string().max(100).when('isStandalone', {
            is: true,
            then: Joi.optional().allow('', null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Colour field is not allowed for products with variants'
            })
        }).messages({
            'string.max': 'Colour must not exceed 100 characters'
        }),
        material: Joi.string().max(100).when('isStandalone', {
            is: true,
            then: Joi.optional().allow('', null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Material field is not allowed for products with variants'
            })
        }).messages({
            'string.max': 'Material must not exceed 100 characters'
        }),
        media: Joi.array().items(Joi.string()).when('isStandalone', {
            is: true,
            then: Joi.optional().allow(null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Media field is not allowed for products with variants'
            })
        }).messages({
            'array.base': 'Media must be an array of strings'
        }),
        unit: Joi.string().valid('cm', 'inches', 'mm', 'ft').when('isStandalone', {
            is: true,
            then: Joi.optional().default('cm'),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Unit field is not allowed for products with variants'
            })
        }).messages({
            'any.only': 'Unit must be one of cm, inches, mm, or ft'
        }),
        barcodeOption: Joi.string().valid('auto', 'manual').when('isStandalone', {
            is: true,
            then: Joi.optional(),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Barcode option field is not allowed for products with variants'
            })
        }).messages({
            'any.only': 'Barcode option must be "auto" or "manual"'
        }),
        manualBarcode: Joi.number()
            .integer()
            .min(100000)
            .max(999999)
            .when('isStandalone', {
                is: true,
                then: Joi.when('barcodeOption', {
                    is: 'manual',
                    then: Joi.required().messages({
                        'any.required': 'Manual barcode is required',
                        'number.base': 'Barcode must be a number',
                        'number.min': 'Barcode must be a 6-digit number',
                        'number.max': 'Barcode must be a 6-digit number'
                    }),
                    otherwise: Joi.forbidden().messages({
                        'any.unknown': 'Manual barcode is not allowed when auto-generating'
                    })
                }),
                otherwise: Joi.forbidden().messages({
                    'any.unknown': 'Manual barcode field is not allowed for products with variants'
                })
            })
    })
};

const updateProduct = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Product ID is required'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().required().messages({
            'any.required': 'Name is required'
        }),
        description: Joi.string().optional().allow('', null).messages({
            'string.max': 'Description must be at most 500 characters'
        }),
        categories: Joi.array().items(Joi.string().hex().length(24)).optional().allow(null).messages({
            'array.base': 'Main Categories must be an array of category IDs'
        }),
        subcategories: Joi.array().items(Joi.string().hex().length(24)).optional().allow(null).messages({
            'array.base': 'Sub Categories must be an array of subcategory IDs'
        }),
        isStandalone: Joi.boolean().default(false).messages({
            'boolean.base': 'isStandalone must be a boolean'
        }),
        // Standalone product fields - only required when isStandalone is true
        stockSetting: Joi.string().valid('fifo', 'lifo', 'avg').required().messages({
            'any.required': 'Stock setting is required',
            'any.only': 'Stock setting must be one of fifo, lifo, or avg'
        }),
        size: Joi.string().max(100).when('isStandalone', {
            is: true,
            then: Joi.optional().allow('', null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Size field is not allowed for products with variants'
            })
        }).messages({
            'string.max': 'Size must not exceed 100 characters'
        }),
        design: Joi.string().max(100).when('isStandalone', {
            is: true,
            then: Joi.optional().allow('', null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Design field is not allowed for products with variants'
            })
        }).messages({
            'string.max': 'Design must not exceed 100 characters'
        }),
        length: Joi.number().when('isStandalone', {
            is: true,
            then: Joi.optional().allow(null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Length field is not allowed for products with variants'
            })
        }).messages({
            'number.base': 'Length must be a number'
        }),
        purchasePrice: Joi.number().min(0).when('isStandalone', {
            is: true,
            then: Joi.required().messages({
                'any.required': 'Purchase price is required for standalone products'
            }),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Purchase price field is not allowed for products with variants'
            })
        }).messages({
            'number.min': 'Purchase price must be at least 0'
        }),
        salePrice: Joi.number().min(0).when('isStandalone', {
            is: true,
            then: Joi.required().messages({
                'any.required': 'Sale price is required for standalone products'
            }),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Sale price field is not allowed for products with variants'
            })
        }).messages({
            'number.min': 'Sale price must be at least 0'
        }),
        colour: Joi.string().max(100).when('isStandalone', {
            is: true,
            then: Joi.optional().allow('', null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Colour field is not allowed for products with variants'
            })
        }).messages({
            'string.max': 'Colour must not exceed 100 characters'
        }),
        material: Joi.string().max(100).when('isStandalone', {
            is: true,
            then: Joi.optional().allow('', null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Material field is not allowed for products with variants'
            })
        }).messages({
                'string.max': 'Material must not exceed 100 characters'
        }),
        media: Joi.array().items(Joi.string()).when('isStandalone', {
            is: true,
            then: Joi.optional().allow(null),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Media field is not allowed for products with variants'
            })
        }).messages({
            'array.base': 'Media must be an array of strings'
        }),
        unit: Joi.string().valid('cm', 'inches', 'mm', 'ft').when('isStandalone', {
            is: true,
            then: Joi.optional().default('cm'),
            otherwise: Joi.forbidden().messages({
                'any.unknown': 'Unit field is not allowed for products with variants'
            })
        }).messages({
            'any.only': 'Unit must be one of cm, inches, mm, or ft'
        })
    })
};

const deleteProduct = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Product ID is required'
        })
    })
};

const getAllProducts = {
    [Segments.BODY]: Joi.object().keys({
        page: Joi.number().integer().min(1).default(1).optional().messages({
            'number.base': 'Page must be a number',
            'number.integer': 'Page must be an integer',
            'number.min': 'Page must be at least 1'
        }),
        limit: Joi.number().integer().min(1).max(100).default(10).optional().messages({
            'number.base': 'Limit must be a number',
            'number.integer': 'Limit must be an integer',
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit must not exceed 100'
        }),
        search: Joi.string().max(100).optional().allow('').messages({
            'string.max': 'Search term must not exceed 100 characters'
        }),
        category: Joi.string().hex().length(24).optional().allow('').messages({
            'string.hex': 'Category must be a valid ObjectId',
            'string.length': 'Category must be a valid ObjectId'
        }),
        subcategory: Joi.string().hex().length(24).optional().allow('').messages({
            'string.hex': 'Subcategory must be a valid ObjectId',
            'string.length': 'Subcategory must be a valid ObjectId'
        }),
        sortBy: Joi.string().valid('createdAt', 'name', 'updatedAt').default('createdAt').optional().messages({
            'any.only': 'Sort by must be one of createdAt, name, or updatedAt'
        }),
        sortOrder: Joi.string().valid('asc', 'desc').default('desc').optional().messages({
            'any.only': 'Sort order must be asc or desc'
        })
    })
};

const getStandaloneProducts = {
    [Segments.BODY]: Joi.object().keys({
        page: Joi.number().integer().min(1).default(1).optional().messages({
            'number.base': 'Page must be a number',
            'number.integer': 'Page must be an integer',
            'number.min': 'Page must be at least 1'
        }),
        limit: Joi.number().integer().min(1).max(100).default(10).optional().messages({
            'number.base': 'Limit must be a number',
            'number.integer': 'Limit must be an integer',
            'number.min': 'Limit must be at least 1',
            'number.max': 'Limit must not exceed 100'
        }),
        search: Joi.string().max(100).optional().allow('').messages({
            'string.max': 'Search term must not exceed 100 characters'
        }),
        category: Joi.string().hex().length(24).optional().allow('').messages({
            'string.hex': 'Category must be a valid ObjectId',
            'string.length': 'Category must be a valid ObjectId'
        }),
        subcategory: Joi.string().hex().length(24).optional().allow('').messages({
            'string.hex': 'Subcategory must be a valid ObjectId',
            'string.length': 'Subcategory must be a valid ObjectId'
        }),
        sortBy: Joi.string().valid('createdAt', 'name', 'updatedAt').default('createdAt').optional().messages({
            'any.only': 'Sort by must be one of createdAt, name, or updatedAt'
        }),
        sortOrder: Joi.string().valid('asc', 'desc').default('desc').optional().messages({
            'any.only': 'Sort order must be asc or desc'
        })
    })
};

const getProduct = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required()
    })
};

const getByBarcode = {
    [Segments.PARAMS]: Joi.object().keys({
        barcode: Joi.number()
            .integer()
            .min(100000)
            .max(999999)
            .required()
            .messages({
                'number.base': 'Barcode must be a number',
                'number.min': 'Barcode must be exactly 6 digits',
                'number.max': 'Barcode must be exactly 6 digits',
                'any.required': 'Barcode is required'
            })
    })
};

module.exports = {
    createProduct,
    updateProduct,
    deleteProduct,
    getAllProducts,
    getStandaloneProducts,
    getProduct,
    getByBarcode
};
