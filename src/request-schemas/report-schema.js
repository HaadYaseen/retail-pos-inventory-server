const { Joi, Segments } = require('celebrate');
const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const generateProfitLoss = {
    [Segments.BODY]: Joi.object()
        .keys({
            // Time frame (optional if startDate/endDate provided)
            timeFrame: Joi.string().valid('today', 'weekly', 'monthly', 'annual').optional().messages({
                'any.only': 'Time frame must be today, weekly, monthly, or annual'
            }),
            // Custom date range (optional if timeFrame provided)
            startDate: Joi.date().iso().optional().messages({
                'date.base': 'Invalid start date format'
            }),
            endDate: Joi.date().iso().min(Joi.ref('startDate')).optional().messages({
                'date.base': 'Invalid end date format',
                'date.min': 'End date must be greater than or equal to start date'
            }),
            // Filters
            branch: Joi.string().regex(objectIdPattern).optional().allow('', null).messages({
                'string.pattern.base': 'Invalid Branch ID format'
            }),
            warehouse: Joi.string().regex(objectIdPattern).optional().allow('', null).messages({
                'string.pattern.base': 'Invalid Warehouse ID format'
            }),
            // Pagination
            page: Joi.number().integer().min(1).optional().default(1).messages({
                'number.base': 'Page must be a number',
                'number.min': 'Page must be at least 1'
            }),
            limit: Joi.number().integer().min(1).max(100).optional().default(10).messages({
                'number.base': 'Limit must be a number',
                'number.min': 'Limit must be at least 1',
                'number.max': 'Limit must not exceed 100'
            }),
            // Sorting
            sortBy: Joi.string().valid('createdAt', 'grandTotal', 'profit', 'customSaleId').optional().default('createdAt').messages({
                'any.only': 'Sort by must be createdAt, grandTotal, profit, or customSaleId'
            }),
            sortOrder: Joi.string().valid('asc', 'desc').optional().default('desc').messages({
                'any.only': 'Sort order must be asc or desc'
            })
        })
        .or('timeFrame', 'startDate')
        .messages({
            'object.missing': 'Either timeFrame or startDate must be provided'
        })
};

const generateCashBook = {
    [Segments.BODY]: Joi.object().keys({
        timeFrame: Joi.string().valid('today', 'yesterday', 'last_month', 'last_year', 'custom').optional().default('today').messages({
            'any.only': 'Time frame must be today, yesterday, last_month, last_year, or custom'
        }),
        startDate: Joi.date().iso().optional().messages({
            'date.base': 'Invalid start date format'
        }),
        endDate: Joi.date().iso().optional().messages({
            'date.base': 'Invalid end date format'
        }),
        branch: Joi.string().regex(objectIdPattern).optional().allow('', null).messages({
            'string.pattern.base': 'Invalid Branch ID format'
        }),
        warehouse: Joi.string().regex(objectIdPattern).optional().allow('', null).messages({
            'string.pattern.base': 'Invalid Warehouse ID format'
        })
    })
};

const ReportValidator = {
    generateProfitLoss,
    generateCashBook
};

module.exports = ReportValidator;
