const { Joi, Segments } = require('celebrate');

const createProductVariant = {
    [Segments.BODY]: Joi.object().keys({
        product: Joi.string().required().messages({
            'any.required': 'Product ID is required'
        }),
        size: Joi.string().max(80).optional().allow('', null).messages({
            'string.max': 'Size must not exceed 80 characters'
        }),
        design: Joi.string().max(100).optional().allow('', null).messages({
            'string.max': 'Design must not exceed 100 characters'
        }),
        length: Joi.number().optional().allow(null).messages({
            'number.base': 'Length must be a number'
        }),
        width: Joi.number().optional().allow(null).messages({
            'number.base': 'Width must be a number'
        }),
        purchasePrice: Joi.number().required().min(0).messages({
            'any.required': 'Purchase price is required',
            'number.min': 'Purchase price must be at least 0'
        }),
        salePrice: Joi.number().required().min(0).messages({
            'any.required': 'Sale price is required',
            'number.min': 'Sale price must be at least 0'
        }),
        colour: Joi.string().max(100).optional().allow('', null).messages({
            'string.max': 'Colour must not exceed 100 characters'
        }),
        material: Joi.string().max(100).optional().allow('', null).messages({
            'string.max': 'Material must not exceed 100 characters'
        }),
        media: Joi.array().items(Joi.string()).optional().default([]).messages({
            'array.base': 'Media must be an array of strings'
        }),
        barcodeOption: Joi.string().valid('auto', 'manual').optional().default('auto').messages({
            'any.only': 'Barcode option must be "auto" or "manual"'
        }),
        manualBarcode: Joi.number()
            .integer()
            .min(100000)
            .max(999999)
            .when('barcodeOption', {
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
            }).optional(),
        unit: Joi.string().valid('cm', 'inches', 'mm', 'ft', 'm').default('cm').messages({
            'any.only': 'Unit must be one of cm, inches, mm, ft, or m'
        })
    })
};

const updateProductVariant = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Product Variant ID is required'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        product: Joi.string().optional().messages({
            'string.base': 'Product ID must be a string'
        }),
        size: Joi.string().max(100).optional().allow('', null).messages({
            'string.max': 'Size must not exceed 100 characters'
        }),
        design: Joi.string().max(100).optional().allow('', null).messages({
            'string.max': 'Design must not exceed 100 characters'
        }),
        length: Joi.number().optional().allow(null).messages({
            'number.base': 'Length must be a number'
        }),
        width: Joi.number().optional().allow(null).messages({
            'number.base': 'Width must be a number'
        }),
        purchasePrice: Joi.number().min(0).optional().messages({
            'number.min': 'Purchase price must be at least 0'
        }),
        salePrice: Joi.number().min(0).optional().messages({
            'number.min': 'Sale price must be at least 0'
        }),
        colour: Joi.string().max(100).optional().allow('', null).messages({
            'string.max': 'Colour must not exceed 100 characters'
        }),
        material: Joi.string().max(100).optional().allow('', null).messages({
            'string.max': 'Material must not exceed 100 characters'
        }),
        media: Joi.array().items(Joi.string()).optional().default([]).messages({
            'array.base': 'Media must be an array of strings'
        }),
        unit: Joi.string().valid('cm', 'inches', 'mm', 'ft', 'm').default('cm').messages({
            'any.only': 'Unit must be one of cm, inches, mm, ft, or m'
        }),
        barcodeOption: Joi.string().valid('auto', 'manual').optional().messages({
            'any.only': 'Barcode option must be "auto" or "manual"'
        }),
        manualBarcode: Joi.number()
            .integer()
            .min(100000)
            .max(999999)
            .when('barcodeOption', {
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
            }).optional(),
    })
};

const deleteProductVariant = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Product Variant ID is required'
        })
    })
};

const getAllProductVariants = {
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
        })
    })
};

const getProductVariantViaBarcode = {
    [Segments.PARAMS]: Joi.object().keys({
        barcode: Joi.number().integer().min(100000).max(999999).required().messages({
            'number.base': 'Barcode must be a number',
            'number.min': 'Barcode must be exactly 6 digits',
            'number.max': 'Barcode must be exactly 6 digits',
            'any.required': 'Barcode is required'
        })
    })
};

const getProductVariantsByProductID = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Product ID is required'
        })
    })
};

const getAllBarcodes = {
    [Segments.BODY]: Joi.object().keys({
        limit: Joi.number().optional().greater(0).messages({
            'number.base': 'Limit must be a number',
            'number.greater': 'Limit must be greater than 0'
        }),
        page: Joi.number().optional().greater(0).messages({
            'number.base': 'Page must be a number',
            'number.greater': 'Page must be greater than 0'
        })
    })
};

const getPaginatedBarcodes = {
    [Segments.QUERY]: Joi.object().keys({
        limit: Joi.number().optional().greater(0).messages({
            'number.base': 'Limit must be a number',
            'number.greater': 'Limit must be greater than 0'
        }),
        page: Joi.number().optional().greater(0).messages({
            'number.base': 'Page must be a number',
            'number.greater': 'Page must be greater than 0'
        }),
        barcodeNumber: Joi.number().optional().greater(0).messages({
            'number.base': 'Barcode must be a number',
            'number.greater': 'Barcode must be greater than 0'
        })
    })
};

const searchVariants = {
    [Segments.BODY]: Joi.object().keys({
        search: Joi.string().optional().allow('').max(100).messages({
            'string.max': 'Search term cannot exceed 100 characters'
        }),
        page: Joi.number().optional().greater(0).default(1).messages({
            'number.base': 'Page must be a number',
            'number.greater': 'Page must be greater than 0'
        }),
        limit: Joi.number().optional().greater(0).max(100).default(20).messages({
            'number.base': 'Limit must be a number',
            'number.greater': 'Limit must be greater than 0',
            'number.max': 'Limit cannot exceed 100'
        })
    })
};

const searchByBarcode = {
    [Segments.BODY]: Joi.object().keys({
        barcode: Joi.number().required().messages({
            'any.required': 'Barcode is required',
            'number.base': 'Barcode must be a number'
        })
    })
};

module.exports = {
    createProductVariant,
    updateProductVariant,
    deleteProductVariant,
    getAllProductVariants,
    getProductVariantViaBarcode,
    getProductVariantsByProductID,
    getAllBarcodes,
    getPaginatedBarcodes,
    searchVariants,
    searchByBarcode
};
