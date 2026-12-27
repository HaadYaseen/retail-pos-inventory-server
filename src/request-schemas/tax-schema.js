const { Joi } = require('celebrate');

const TaxValidator = {
    createTax: {
        body: Joi.object({
            taxPercentage: Joi.number()
                .min(0)
                .max(100)
                .required()
                .messages({
                    'number.base': 'Tax percentage must be a number',
                    'number.min': 'Tax percentage must be at least 0',
                    'number.max': 'Tax percentage cannot exceed 100',
                    'any.required': 'Tax percentage is required'
                })
        })
    },

    getTax: {
        query: Joi.object({})
    }
};

module.exports = TaxValidator; 