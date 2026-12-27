const { Joi, Segments } = require('celebrate');

const createSubcategory = {
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().required().max(50).messages({
            'any.required': 'Name is required',
            'string.max': 'Name must be at most 50 characters'
        }),
        category: Joi.string().required().messages({
            'any.required': 'Category ID is required'
        })
    })
};

const updateSubcategory = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Subcategory ID is required'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().max(50).messages({
            'string.max': 'Name must be at most 50 characters'
        }),
        category: Joi.string()
    })
};

const deleteSubcategory = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Subcategory ID is required'
        })
    })
};

const getAllSubcategories = {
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
        sortBy: Joi.string().valid('createdAt', 'name', 'updatedAt').default('createdAt').optional().messages({
            'any.only': 'Sort by must be one of createdAt, name, or updatedAt'
        }),
        sortOrder: Joi.string().valid('asc', 'desc').default('desc').optional().messages({
            'any.only': 'Sort order must be asc or desc'
        })
    })
};

const getSubcategory = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Subcategory ID is required'
        })
    })
};

module.exports = {
    createSubcategory,
    updateSubcategory,
    deleteSubcategory,
    getAllSubcategories,
    getSubcategory
};
