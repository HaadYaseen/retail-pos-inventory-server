const { Joi } = require('celebrate');

// Validation schema for location-based variant search
const searchVariantsByLocationSchema = {
    body: Joi.object({
        search: Joi.string().allow('').optional(),
        page: Joi.number().integer().min(1).default(1),
        limit: Joi.number().integer().min(1).max(100).default(20),
        saleSource: Joi.string().valid('warehouse', 'branch', 'both').default('both'),
        sourceId: Joi.string().allow('').optional().when('saleSource', {
            is: 'warehouse',
            then: Joi.string().required(),
            otherwise: Joi.string().optional()
        }),
        /** When saleSource is both: qty at this branch/warehouse (for max qty / deduction location). */
        fulfillmentSaleSource: Joi.string().valid('warehouse', 'branch').optional(),
        fulfillmentSourceId: Joi.string().allow('').optional(),
        subcategoryId: Joi.string().allow('', null).optional()
    })
};

// Validation schema for location-based barcode search
const searchBarcodeByLocationSchema = {
    body: Joi.object({
        barcode: Joi.alternatives().try(
            Joi.string().required(),
            Joi.number().required()
        ).required(),
        saleSource: Joi.string().valid('warehouse', 'branch', 'both').default('both'),
        sourceId: Joi.string().allow('').optional().when('saleSource', {
            is: 'warehouse',
            then: Joi.string().required(),
            otherwise: Joi.string().optional()
        }),
        fulfillmentSaleSource: Joi.string().valid('warehouse', 'branch').optional(),
        fulfillmentSourceId: Joi.string().allow('').optional()
    })
};

module.exports = {
    searchVariantsByLocationSchema,
    searchBarcodeByLocationSchema
};
