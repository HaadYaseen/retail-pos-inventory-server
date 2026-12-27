const { Joi } = require('celebrate');

const createSupplier = {
    body: Joi.object({
        name: Joi.string().required().max(100).messages({
            'string.empty': 'Name is required',
            'string.max': 'Name cannot exceed 100 characters'
        }),
        companyName: Joi.string().optional().allow('').max(150).messages({
            'string.max': 'Company name cannot exceed 150 characters'
        }),
        phone: Joi.string().optional().allow('').max(15).messages({
            'string.max': 'Phone number cannot exceed 15 characters'
        }),
        email: Joi.string().email().optional().allow('').max(100).messages({
            'string.email': 'Please provide a valid email address',
            'string.max': 'Email cannot exceed 100 characters'
        }),
        address: Joi.object({
            street: Joi.string().optional().allow('').max(200).messages({
                'string.max': 'Street address cannot exceed 200 characters'
            }),
            city: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'City cannot exceed 50 characters'
            }),
            state: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'State cannot exceed 50 characters'
            }),
            country: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'Country cannot exceed 50 characters'
            }),
            postalCode: Joi.string().optional().allow('').max(10).messages({
                'string.max': 'Postal code cannot exceed 10 characters'
            })
        }).optional(),
        contactPerson: Joi.object({
            name: Joi.string().optional().allow('').max(100).messages({
                'string.max': 'Contact person name cannot exceed 100 characters'
            }),
            phone: Joi.string().optional().allow('').max(15).messages({
                'string.max': 'Contact person phone cannot exceed 15 characters'
            }),
            email: Joi.string().email().optional().allow('').max(100).messages({
                'string.email': 'Please provide a valid contact person email address',
                'string.max': 'Contact person email cannot exceed 100 characters'
            })
        }).optional(),
        businessType: Joi.string().optional().allow('').valid('manufacturer', 'wholesaler', 'distributor', 'retailer', 'importer', 'exporter', 'other').messages({
            'any.only': 'Business type must be one of: manufacturer, wholesaler, distributor, retailer, importer, exporter, other'
        }),
        taxNumber: Joi.string().optional().allow('').max(50).messages({
            'string.max': 'Tax number cannot exceed 50 characters'
        }),
        ntnNumber: Joi.string().optional().allow('').max(50).messages({
            'string.max': 'NTN number cannot exceed 50 characters'
        }),
        strnNumber: Joi.string().optional().allow('').max(50).messages({
            'string.max': 'STRN number cannot exceed 50 characters'
        }),
        creditLimit: Joi.number().optional().min(0).messages({
            'number.min': 'Credit limit cannot be negative'
        }),
        openingBalance: Joi.number().optional().messages({
            'number.base': 'Opening balance must be a number'
        }),
        currentBalance: Joi.number().optional().messages({
            'number.base': 'Current balance must be a number'
        }),
        paymentTerms: Joi.string().optional().allow('').valid('cash', '7_days', '15_days', '30_days', '45_days', '60_days', '90_days', 'other').messages({
            'any.only': 'Payment terms must be one of: cash, 7_days, 15_days, 30_days, 45_days, 60_days, 90_days, other'
        }),
        isActive: Joi.boolean().optional(),
        isPreferred: Joi.boolean().optional(),
        rating: Joi.number().optional().min(0).max(5).messages({
            'number.min': 'Rating must be at least 0',
            'number.max': 'Rating cannot exceed 5'
        }),
        notes: Joi.string().optional().allow('').max(500).messages({
            'string.max': 'Notes cannot exceed 500 characters'
        }),
        productCategories: Joi.array().items(Joi.string().hex().length(24)).optional().messages({
            'array.base': 'Product categories must be an array',
            'string.hex': 'Invalid product category ID format',
            'string.length': 'Product category ID must be 24 characters'
        }),
        bankDetails: Joi.object({
            bankName: Joi.string().optional().allow('').max(100).messages({
                'string.max': 'Bank name cannot exceed 100 characters'
            }),
            accountNumber: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'Account number cannot exceed 50 characters'
            }),
            accountTitle: Joi.string().optional().allow('').max(100).messages({
                'string.max': 'Account title cannot exceed 100 characters'
            }),
            iban: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'IBAN cannot exceed 50 characters'
            })
        }).optional(),
        website: Joi.string().uri().optional().allow('').max(200).messages({
            'string.uri': 'Please provide a valid website URL',
            'string.max': 'Website URL cannot exceed 200 characters'
        }),
        socialMedia: Joi.object({
            facebook: Joi.string().uri().optional().allow('').max(200).messages({
                'string.uri': 'Please provide a valid Facebook URL',
                'string.max': 'Facebook URL cannot exceed 200 characters'
            }),
            instagram: Joi.string().uri().optional().allow('').max(200).messages({
                'string.uri': 'Please provide a valid Instagram URL',
                'string.max': 'Instagram URL cannot exceed 200 characters'
            }),
            linkedin: Joi.string().uri().optional().allow('').max(200).messages({
                'string.uri': 'Please provide a valid LinkedIn URL',
                'string.max': 'LinkedIn URL cannot exceed 200 characters'
            })
        }).optional()
    })
};

const updateSupplier = {
    params: Joi.object({
        id: Joi.string().hex().length(24).required().messages({
            'string.hex': 'Invalid supplier ID format',
            'string.length': 'Supplier ID must be 24 characters',
            'any.required': 'Supplier ID is required'
        })
    }),
    body: Joi.object({
        name: Joi.string().optional().allow('').max(100).messages({
            'string.max': 'Name cannot exceed 100 characters'
        }),
        companyName: Joi.string().optional().allow('').max(150).messages({
            'string.max': 'Company name cannot exceed 150 characters'
        }),
        phone: Joi.string().optional().allow('').max(15).messages({
            'string.max': 'Phone number cannot exceed 15 characters'
        }),
        email: Joi.string().email().optional().allow('').max(100).messages({
            'string.email': 'Please provide a valid email address',
            'string.max': 'Email cannot exceed 100 characters'
        }),
        address: Joi.object({
            street: Joi.string().optional().allow('').max(200).messages({
                'string.max': 'Street address cannot exceed 200 characters'
            }),
            city: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'City cannot exceed 50 characters'
            }),
            state: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'State cannot exceed 50 characters'
            }),
            country: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'Country cannot exceed 50 characters'
            }),
            postalCode: Joi.string().optional().allow('').max(10).messages({
                'string.max': 'Postal code cannot exceed 10 characters'
            })
        }).optional(),
        contactPerson: Joi.object({
            name: Joi.string().optional().allow('').max(100).messages({
                'string.max': 'Contact person name cannot exceed 100 characters'
            }),
            phone: Joi.string().optional().allow('').max(15).messages({
                'string.max': 'Contact person phone cannot exceed 15 characters'
            }),
            email: Joi.string().email().optional().allow('').max(100).messages({
                'string.email': 'Please provide a valid contact person email address',
                'string.max': 'Contact person email cannot exceed 100 characters'
            })
        }).optional(),
        businessType: Joi.string().optional().allow('').valid('manufacturer', 'wholesaler', 'distributor', 'retailer', 'importer', 'exporter', 'other').messages({
            'any.only': 'Business type must be one of: manufacturer, wholesaler, distributor, retailer, importer, exporter, other'
        }),
        taxNumber: Joi.string().optional().allow('').max(50).messages({
            'string.max': 'Tax number cannot exceed 50 characters'
        }),
        ntnNumber: Joi.string().optional().allow('').max(50).messages({
            'string.max': 'NTN number cannot exceed 50 characters'
        }),
        strnNumber: Joi.string().optional().allow('').max(50).messages({
            'string.max': 'STRN number cannot exceed 50 characters'
        }),
        creditLimit: Joi.number().optional().min(0).messages({
            'number.min': 'Credit limit cannot be negative'
        }),
        openingBalance: Joi.number().optional().messages({
            'number.base': 'Opening balance must be a number'
        }),
        currentBalance: Joi.number().optional().messages({
            'number.base': 'Current balance must be a number'
        }),
        paymentTerms: Joi.string().optional().allow('').valid('cash', '7_days', '15_days', '30_days', '45_days', '60_days', '90_days', 'other').messages({
            'any.only': 'Payment terms must be one of: cash, 7_days, 15_days, 30_days, 45_days, 60_days, 90_days, other'
        }),
        isActive: Joi.boolean().optional(),
        isPreferred: Joi.boolean().optional(),
        rating: Joi.number().optional().min(0).max(5).messages({
            'number.min': 'Rating must be at least 0',
            'number.max': 'Rating cannot exceed 5'
        }),
        notes: Joi.string().optional().allow('').max(500).messages({
            'string.max': 'Notes cannot exceed 500 characters'
        }),
        productCategories: Joi.array().items(Joi.string().hex().length(24)).optional().messages({
            'array.base': 'Product categories must be an array',
            'string.hex': 'Invalid product category ID format',
            'string.length': 'Product category ID must be 24 characters'
        }),
        bankDetails: Joi.object({
            bankName: Joi.string().optional().allow('').max(100).messages({
                'string.max': 'Bank name cannot exceed 100 characters'
            }),
            accountNumber: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'Account number cannot exceed 50 characters'
            }),
            accountTitle: Joi.string().optional().allow('').max(100).messages({
                'string.max': 'Account title cannot exceed 100 characters'
            }),
            iban: Joi.string().optional().allow('').max(50).messages({
                'string.max': 'IBAN cannot exceed 50 characters'
            })
        }).optional(),
        website: Joi.string().uri().optional().allow('').max(200).messages({
            'string.uri': 'Please provide a valid website URL',
            'string.max': 'Website URL cannot exceed 200 characters'
        }),
        socialMedia: Joi.object({
            facebook: Joi.string().uri().optional().allow('').max(200).messages({
                'string.uri': 'Please provide a valid Facebook URL',
                'string.max': 'Facebook URL cannot exceed 200 characters'
            }),
            instagram: Joi.string().uri().optional().allow('').max(200).messages({
                'string.uri': 'Please provide a valid Instagram URL',
                'string.max': 'Instagram URL cannot exceed 200 characters'
            }),
            linkedin: Joi.string().uri().optional().allow('').max(200).messages({
                'string.uri': 'Please provide a valid LinkedIn URL',
                'string.max': 'LinkedIn URL cannot exceed 200 characters'
            })
        }).optional()
    })
};

const getSupplier = {
    params: Joi.object({
        id: Joi.string().hex().length(24).required().messages({
            'string.hex': 'Invalid supplier ID format',
            'string.length': 'Supplier ID must be 24 characters',
            'any.required': 'Supplier ID is required'
        })
    })
};

const deleteSupplier = {
    params: Joi.object({
        id: Joi.string().hex().length(24).required().messages({
            'string.hex': 'Invalid supplier ID format',
            'string.length': 'Supplier ID must be 24 characters',
            'any.required': 'Supplier ID is required'
        })
    })
};

module.exports = {
    createSupplier,
    updateSupplier,
    getSupplier,
    deleteSupplier
}; 