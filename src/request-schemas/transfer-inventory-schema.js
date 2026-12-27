const { Joi, Segments } = require('celebrate');

const createWarehouseToBranchTransfer = {
    [Segments.BODY]: Joi.object().keys({
        warehouse: Joi.string().hex().length(24).required().messages({
            'any.required': 'Warehouse ID is required',
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        branch: Joi.string().hex().length(24).required().messages({
            'any.required': 'Branch ID is required',
            'string.hex': 'Invalid branch ID format',
            'string.length': 'Branch ID must be 24 characters'
        }),
        barcode: Joi.string().hex().length(24).required().messages({
            'any.required': 'Barcode is required',
            'string.hex': 'Invalid barcode format',
            'string.length': 'Barcode must be 24 characters'
        }),
        quantity: Joi.number().min(1).required().messages({
            'any.required': 'Quantity is required',
            'number.min': 'Quantity must be at least 1',
            'number.base': 'Quantity must be a number'
        }),
        transferDate: Joi.date().optional().messages({
            'date.base': 'Invalid date format'
        }),
        reason: Joi.string().optional().allow('')
    })
};

const createBranchToWarehouseReturn = {
    [Segments.BODY]: Joi.object().keys({
        warehouse: Joi.string().hex().length(24).required().messages({
            'any.required': 'Warehouse ID is required',
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        branch: Joi.string().hex().length(24).required().messages({
            'any.required': 'Branch ID is required',
            'string.hex': 'Invalid branch ID format',
            'string.length': 'Branch ID must be 24 characters'
        }),
        barcode: Joi.string().hex().length(24).required().messages({
            'any.required': 'Barcode is required',
            'string.hex': 'Invalid barcode format',
            'string.length': 'Barcode must be 24 characters'
        }),
        quantity: Joi.number().min(1).required().messages({
            'any.required': 'Quantity is required',
            'number.min': 'Quantity must be at least 1',
            'number.base': 'Quantity must be a number'
        }),
        transferDate: Joi.date().optional().messages({
            'date.base': 'Invalid date format'
        }),
        reason: Joi.string().optional().allow('')
    })
};

const createTransfer = {
    [Segments.BODY]: Joi.object().keys({
        direction: Joi.string().valid('WarehouseToBranch', 'BranchToWarehouse').required().messages({
            'any.required': 'Direction is required',
            'any.only': 'Invalid direction. Valid values: WarehouseToBranch, BranchToWarehouse'
        }),
        warehouse: Joi.string().hex().length(24).required().messages({
            'any.required': 'Warehouse ID is required',
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        branch: Joi.string().hex().length(24).required().messages({
            'any.required': 'Branch ID is required',
            'string.hex': 'Invalid branch ID format',
            'string.length': 'Branch ID must be 24 characters'
        }),
        barcode: Joi.string().hex().length(24).required().messages({
            'any.required': 'Barcode is required',
            'string.hex': 'Invalid barcode format',
            'string.length': 'Barcode must be 24 characters'
        }),
        quantity: Joi.number().min(1).required().messages({
            'any.required': 'Quantity is required',
            'number.min': 'Quantity must be at least 1',
            'number.base': 'Quantity must be a number'
        }),
        transferDate: Joi.date().required().messages({
            'any.required': 'Transfer date is required',
            'date.base': 'Invalid date format'
        }),
        reason: Joi.string().optional().allow('')
    })
};

const createBulkTransfer = {
    [Segments.BODY]: Joi.object().keys({
        transfers: Joi.array().items(
            Joi.object().keys({
                direction: Joi.string().valid('WarehouseToBranch', 'BranchToWarehouse').required().messages({
                    'any.required': 'Direction is required',
                    'any.only': 'Invalid direction. Valid values: WarehouseToBranch, BranchToWarehouse'
                }),
                warehouse: Joi.string().hex().length(24).required().messages({
                    'any.required': 'Warehouse ID is required',
                    'string.hex': 'Invalid warehouse ID format',
                    'string.length': 'Warehouse ID must be 24 characters'
                }),
                branch: Joi.string().hex().length(24).required().messages({
                    'any.required': 'Branch ID is required',
                    'string.hex': 'Invalid branch ID format',
                    'string.length': 'Branch ID must be 24 characters'
                }),
                barcode: Joi.string().hex().length(24).required().messages({
                    'any.required': 'Barcode is required',
                    'string.hex': 'Invalid barcode format',
                    'string.length': 'Barcode must be 24 characters'
                }),
                quantity: Joi.number().min(1).required().messages({
                    'any.required': 'Quantity is required',
                    'number.min': 'Quantity must be at least 1',
                    'number.base': 'Quantity must be a number'
                }),
                transferDate: Joi.date().required().messages({
                    'any.required': 'Transfer date is required',
                    'date.base': 'Invalid date format'
                }),
                reason: Joi.string().optional().allow('')
            })
        ).min(1).max(50).required().messages({
            'array.min': 'At least one transfer is required',
            'array.max': 'Maximum 50 transfers allowed per bulk operation',
            'any.required': 'Transfers array is required'
        })
    })
};

const updateTransfer = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Transfer ID is required',
            'string.hex': 'Invalid transfer ID format',
            'string.length': 'Transfer ID must be 24 characters'
        })
    }),
    [Segments.BODY]: Joi.object().keys({
        direction: Joi.string().valid('WarehouseToBranch', 'BranchToWarehouse').messages({
            'any.only': 'Invalid direction. Valid values: WarehouseToBranch, BranchToWarehouse'
        }),
        warehouse: Joi.string().hex().length(24).messages({
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        }),
        branch: Joi.string().hex().length(24).messages({
            'string.hex': 'Invalid branch ID format',
            'string.length': 'Branch ID must be 24 characters'
        }),
        barcode: Joi.string().hex().length(24).required().messages({
            'any.required': 'Barcode is required',
            'string.hex': 'Invalid barcode format',
            'string.length': 'Barcode must be 24 characters'
        }),
        quantity: Joi.number().min(1).messages({
            'number.min': 'Quantity must be at least 1',
            'number.base': 'Quantity must be a number'
        }),
        transferDate: Joi.date().messages({
            'date.base': 'Invalid date format'
        }),
        reason: Joi.string().optional().allow('')
    })
};

const deleteTransfer = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Transfer ID is required',
            'string.hex': 'Invalid transfer ID format',
            'string.length': 'Transfer ID must be 24 characters'
        })
    })
};

const getTransfer = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Transfer ID is required',
            'string.hex': 'Invalid transfer ID format',
            'string.length': 'Transfer ID must be 24 characters'
        })
    })
};

const getTransfersByWarehouseId = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Warehouse ID is required',
            'string.hex': 'Invalid warehouse ID format',
            'string.length': 'Warehouse ID must be 24 characters'
        })
    })
};

const getTransfersByBranchId = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required().messages({
            'any.required': 'Branch ID is required',
            'string.hex': 'Invalid branch ID format',
            'string.length': 'Branch ID must be 24 characters'
        })
    })
};

const getAllTransfers = {
    [Segments.QUERY]: Joi.object().keys({
        page: Joi.number().integer().min(1).optional(),
        limit: Joi.number().integer().min(1).optional(),
        branch: Joi.string().hex().length(24).optional().allow(''),
        warehouse: Joi.string().hex().length(24).optional().allow(''),
        timeFrame: Joi.string().valid('daily', 'monthly', 'annual').optional().allow(''),
        direction: Joi.string().valid('WarehouseToBranch', 'BranchToWarehouse').optional().allow(''),
        search: Joi.string().optional().allow('')
    })
};

module.exports = {
    createTransfer,
    createWarehouseToBranchTransfer,
    createBranchToWarehouseReturn,
    createBulkTransfer,
    updateTransfer,
    deleteTransfer,
    getTransfer,
    getTransfersByWarehouseId,
    getTransfersByBranchId,
    getAllTransfers
};
