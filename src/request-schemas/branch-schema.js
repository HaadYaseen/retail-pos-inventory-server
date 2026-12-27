const { Joi, Segments } = require('celebrate');

const createBranch = {
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().required().max(100).messages({
            'any.required': 'Name is required',
            'string.max': 'Name must be at most 100 characters'
        }),
        location: Joi.string().optional().allow('', null).messages({
            'string.max': 'Location must be at most 100 characters'
        }),
        contact: Joi.string().optional().max(15).allow('', null).messages({
            'string.max': 'Contact must be at most 15 characters'
        }),
        // manager: Joi.string().required().messages({
        //     'any.required': 'Manager is required'
        // }),
        // assistantManager: Joi.string().required().messages({
        //     'any.required': 'Assistant Manager is required'
        // })
    })
};

const updateBranch = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Branch ID is required'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().required().max(100).messages({
            'any.required': 'Name is required',
            'string.max': 'Name must be at most 100 characters'
        }),
        location: Joi.string().optional().allow('', null).messages({
            'string.max': 'Location must be at most 100 characters'
        }),
        contact: Joi.string().optional().max(15).allow('', null).messages({
            'string.max': 'Contact must be at most 15 characters'
        }),
        // manager: Joi.string().required().messages({
        //     'any.required': 'Manager is required'
        // }),
        // assistantManager: Joi.string().required().messages({
        //     'any.required': 'Assistant Manager is required'
        // })
    })
};

const deleteBranch = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Branch ID is required'
        })
    })
};

const getAllBranches = {
    [Segments.QUERY]: Joi.object().keys({
        limit: Joi.number().optional().messages({
            // 'any.required': 'Limit is required'
        }),
        page: Joi.number().optional().greater(0).messages({
            // 'any.required': 'Page is required',
            'number.greater': 'Page must be greater than 0'
        })
    })
};

const getBranch = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'Branch ID is required'
        })
    })
};

module.exports = {
    createBranch,
    updateBranch,
    deleteBranch,
    getAllBranches,
    getBranch
};
