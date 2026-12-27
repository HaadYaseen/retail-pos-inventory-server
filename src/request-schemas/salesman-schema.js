const { Joi, Segments } = require('celebrate');

const getSalesmanPerformance = {
    [Segments.QUERY]: Joi.object().keys({
        timeFrame: Joi.string().valid('weekly', 'monthly', 'annual').default('weekly').messages({
            'any.only': 'Time frame must be one of: weekly, monthly, annual'
        }),
        branchId: Joi.string().allow('').optional().messages({
            'string.base': 'Branch ID must be a string'
        }),
        warehouseId: Joi.string().allow('').optional().messages({
            'string.base': 'Warehouse ID must be a string'
        }),
        revenueRange: Joi.string().valid('all', '0-1000', '1000-5000', '5000-10000', '10000-25000', '25000+').default('all').messages({
            'any.only': 'Revenue range must be one of: all, 0-1000, 1000-5000, 5000-10000, 10000-25000, 25000+'
        }),
        salesRange: Joi.string().valid('all', '0-10', '10-25', '25-50', '50-100', '100+').default('all').messages({
            'any.only': 'Sales range must be one of: all, 0-10, 10-25, 25-50, 50-100, 100+'
        }),
        search: Joi.string().allow('').optional().max(100).messages({
            'string.max': 'Search term must not exceed 100 characters'
        })
    })
};

const createSalesman = {
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().required().max(100).messages({
            'string.empty': 'Name is required',
            'string.max': 'Name must not exceed 100 characters'
        }),
        phone: Joi.string().required().max(15).messages({
            'string.empty': 'Phone is required',
            'string.max': 'Phone must not exceed 15 characters'
        }),
        branch: Joi.string().required().messages({
            'string.empty': 'Branch is required'
        })
    })
};

const updateSalesman = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'string.empty': 'Salesman ID is required'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().optional().max(100).messages({
            'string.max': 'Name must not exceed 100 characters'
        }),
        phone: Joi.string().optional().max(15).messages({
            'string.max': 'Phone must not exceed 15 characters'
        }),
        branch: Joi.string().optional().messages({
            'string.base': 'Branch must be a string'
        })
    })
};

const getSalesmanById = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'string.empty': 'Salesman ID is required'
        })
    })
};

const deleteSalesman = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'string.empty': 'Salesman ID is required'
        })
    })
};

module.exports = {
    getSalesmanPerformance,
    createSalesman,
    updateSalesman,
    getSalesmanById,
    deleteSalesman
}; 