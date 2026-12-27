const { Joi, Segments } = require('celebrate');

const createBarcode = {
    [Segments.BODY]: Joi.object().keys({
        productMainCategory: Joi.string().required().messages({
            'any.required': 'Product main category is required'
        }),
        productSubCategory: Joi.string().required().messages({
            'any.required': 'Product subcategory is required'
        }),
        product: Joi.string().required().messages({
            'any.required': 'Product is required'
        }),
        productVariant: Joi.string().required().messages({
            'any.required': 'Product variant is required'
        })
    })
};

module.exports = { createBarcode };
