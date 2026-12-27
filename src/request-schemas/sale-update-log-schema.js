const { Joi, Segments } = require('celebrate');

const getAllSaleUpdateLogs = {
    [Segments.QUERY]: Joi.object()
        .keys({
            page: Joi.number().integer().min(1).default(1).messages({
                'number.base': 'Page must be a number',
                'number.integer': 'Page must be an integer',
                'number.min': 'Page must be at least 1'
            }),
            limit: Joi.number().integer().min(1).max(100).default(20).messages({
                'number.base': 'Limit must be a number',
                'number.integer': 'Limit must be an integer',
                'number.min': 'Limit must be at least 1',
                'number.max': 'Limit cannot exceed 100'
            }),
            branch: Joi.string()
                .regex(/^[0-9a-fA-F]{24}$/)
                .allow(null, '')
                .messages({
                    'string.pattern.base': 'Invalid Branch ID format'
                }),
            updatedBy: Joi.string()
                .regex(/^[0-9a-fA-F]{24}$/)
                .allow(null, '')
                .messages({
                    'string.pattern.base': 'Invalid User ID format'
                }),
            sale: Joi.string()
                .regex(/^[0-9a-fA-F]{24}$/)
                .allow(null, '')
                .messages({
                    'string.pattern.base': 'Invalid Sale ID format'
                }),
            startDate: Joi.string()
                .pattern(/^\d{4}-\d{2}-\d{2}$/)
                .allow(null, '')
                .messages({
                    'string.pattern.base': 'Start date must be in YYYY-MM-DD format'
                }),
            endDate: Joi.string()
                .pattern(/^\d{4}-\d{2}-\d{2}$/)
                .allow(null, '')
                .messages({
                    'string.pattern.base': 'End date must be in YYYY-MM-DD format'
                }),
            minValueChange: Joi.number()
                .min(0)
                .allow(null, '')
                .messages({
                    'number.base': 'Min value change must be a number',
                    'number.min': 'Min value change cannot be negative'
                }),
            maxValueChange: Joi.number()
                .min(0)
                .allow(null, '')
                .messages({
                    'number.base': 'Max value change must be a number',
                    'number.min': 'Max value change cannot be negative'
                })
        })
};

const getSaleUpdateLogs = {
    [Segments.PARAMS]: Joi.object().keys({
        saleId: Joi.string()
            .required()
            .regex(/^[0-9a-fA-F]{24}$/)
            .messages({
                'any.required': 'Sale ID is required',
                'string.pattern.base': 'Invalid Sale ID format'
            })
    }),
    [Segments.QUERY]: Joi.object()
        .keys({
            page: Joi.number().integer().min(1).default(1).messages({
                'number.base': 'Page must be a number',
                'number.integer': 'Page must be an integer',
                'number.min': 'Page must be at least 1'
            }),
            limit: Joi.number().integer().min(1).max(100).default(10).messages({
                'number.base': 'Limit must be a number',
                'number.integer': 'Limit must be an integer',
                'number.min': 'Limit must be at least 1',
                'number.max': 'Limit cannot exceed 100'
            })
        })
};

const getSaleUpdateLogById = {
    [Segments.PARAMS]: Joi.object().keys({
        logId: Joi.string()
            .required()
            .regex(/^[0-9a-fA-F]{24}$/)
            .messages({
                'any.required': 'Log ID is required',
                'string.pattern.base': 'Invalid Log ID format'
            })
    })
};

module.exports = {
    getAllSaleUpdateLogs,
    getSaleUpdateLogs,
    getSaleUpdateLogById
}; 