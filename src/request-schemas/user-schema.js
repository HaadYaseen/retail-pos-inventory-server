const { Joi, Segments } = require('celebrate');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const registerUserByEmail = {
    [Segments.BODY]: Joi.object()
        .keys({
            email: Joi.string().email().optional().allow(null, '').messages({
                'string.email': 'Email must be a valid email address'
            }),
            password: Joi.string()
                .min(8)
                .pattern(/(?=.*[a-z])/, 'lowercase')
                .pattern(/(?=.*[A-Z])/, 'uppercase')
                .pattern(/(?=.*[0-9])/, 'number')
                .pattern(/(?=.*[!@#$%^&*])/, 'special')
                .required()
                .messages({
                    'string.min': 'Password must be at least 8 characters long',
                    'string.pattern.name': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
                    'any.required': 'Password is required'
                }),
            name: Joi.string().required().messages({
                'any.required': 'Name is required'
            }),
            systemRole: Joi.string().required().messages({
                'any.required': 'System role is required'
            }),
            phoneNumber: Joi.string().optional().allow(null, '').messages({
                'string.base': 'Phone number must be a string'
            }),
            profileImage: Joi.string()
                .optional()
                .messages({
                    'string.base': 'Profile image must be a string'
                })
                .allow(null, '')
        })
};

const validOTP = {
    [Segments.BODY]: Joi.object().keys({
        otp: Joi.string().required().messages({
            'any.required': 'OTP is required'
        })
    })
};

const verifiedOTP = {
    [Segments.BODY]: Joi.object().keys({
        email: Joi.string().email().required().messages({
            'string.email': 'Email must be a valid email address',
            'any.required': 'Email is required'
        }),
        otp: Joi.string().required().messages({
            'any.required': 'OTP is required'
        })
    })
};

const forgotPassword = {
    [Segments.BODY]: Joi.object().keys({
        email: Joi.string().email().required().messages({
            'string.email': 'Email must be a valid email address',
            'any.required': 'Email is required'
        }),
        otp: Joi.string().required().messages({
            'any.required': 'OTP is required'
        }),
        newPassword: Joi.string()
            .min(8)
            .pattern(/(?=.*[a-z])/, 'lowercase')
            .pattern(/(?=.*[A-Z])/, 'uppercase')
            .pattern(/(?=.*[0-9])/, 'number')
            .pattern(/(?=.*[!@#$%^&*])/, 'special')
            .required()
            .messages({
                'string.min': 'Password must be at least 8 characters long',
                'string.pattern.name': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
                'any.required': 'Password is required'
            })
    })
};

const sendOTPonEmail = {
    [Segments.BODY]: Joi.object().keys({
        email: Joi.string().email().required().messages({
            'string.email': 'Email must be a valid email address',
            'any.required': 'Email is required'
        })
    })
};

const updatePassword = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.BODY]: Joi.object().keys({
        oldPassword: Joi.string().required().label('Password').messages({
            'any.required': 'Password is required'
        }),
        newPassword: Joi.string()
            .min(8)
            .pattern(/(?=.*[a-z])/, 'lowercase')
            .pattern(/(?=.*[A-Z])/, 'uppercase')
            .pattern(/(?=.*[0-9])/, 'number')
            .pattern(/(?=.*[!@#$%^&*])/, 'special')
            .required()
            .label('Password')
            .messages({
                'string.min': 'Password must be at least 8 characters long',
                'string.pattern.name': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
                'any.required': 'Password is required'
            }),
        warehouses: Joi.array().items(Joi.string()).optional().messages()
    })
};

const updateEmailPassword = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.BODY]: Joi.object().keys({
        email: Joi.string().email().required().messages({
            'string.email': 'Email must be a valid email address',
            'any.required': 'Email is required'
        }),
        password: Joi.string()
            .min(8)
            .pattern(/(?=.*[a-z])/, 'lowercase')
            .pattern(/(?=.*[A-Z])/, 'uppercase')
            .pattern(/(?=.*[0-9])/, 'number')
            .pattern(/(?=.*[!@#$%^&*])/, 'special')
            .required()
            .label('Password')
            .messages({
                'string.min': 'Password must be at least 8 characters long',
                'string.pattern.name': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
                'any.required': 'Password is required'
            }),
        confirmPassword: Joi.string().valid(Joi.ref('password')).required().label('Confirm Password').messages({
            'any.only': 'Passwords do not match',
            'any.required': 'Confirm Password is required'
        })
    })
};

const getAllUsers = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown()
};

const verified = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'ID is required'
        })
    })
};

const loginWithEmail = {
    [Segments.BODY]: Joi.object().keys({
        email: Joi.string().required().messages({
            'any.required': 'Email, username, or phone number is required'
        }),
        password: Joi.string().required().messages({
            'any.required': 'Password is required'
        })
    })
};

const createProfile = {
    [Segments.BODY]: Joi.object().keys({
        userName: Joi.string().max(15).alphanum().required().label('Username').messages({
            'string.max': 'Username must be at most 15 characters long',
            'string.alphanum': 'Username must contain only alphanumeric characters',
            'any.required': 'Username is required'
        })
        // gender: Joi.string().required().valid(CONSTANT_ENUM.GENDER.MALE, CONSTANT_ENUM.GENDER.FEMALE).messages({
        //     'any.only': 'Gender must be male or female',
        //     'any.required': 'Gender is required'
        // })
    })
};

const deleteUser = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'ID is required'
        })
    })
};

const deleteAccount = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown()
};

// not being used in this project
const updateMyProfile = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().required().messages({
            'any.required': 'Name is required'
        }),
        phoneNumber: Joi.number().required().messages({
            'any.required': 'Phone number is required'
        })
        // password: Joi.string()
        //     .optional()
        //     .min(8)
        //     .pattern(/(?=.*[a-z])/, 'lowercase')
        //     .pattern(/(?=.*[A-Z])/, 'uppercase')
        //     .pattern(/(?=.*[0-9])/, 'number')
        //     .pattern(/(?=.*[!@#$%^&*])/, 'special')
        //     .required()
        //     .label('Password')
        //     .messages({
        //         'string.min': 'Password must be at least 8 characters long',
        //         'string.pattern.name': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
        //         'any.required': 'Password is required'
        //     })
    })
};

const updateUserProfile = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'ID is required'
        })
    }),
    [Segments.BODY]: Joi.object()
        .keys({
            name: Joi.string().required().messages({
                'any.required': 'Name is required'
            }),
            email: Joi.string().email().optional().allow(null, '').messages({
                'string.email': 'Email must be a valid email address'
            }),
            systemRole: Joi.string()
                .required()
                .messages({
                    'any.required': 'System role is required'
                }),
            phoneNumber: Joi.string().optional().allow(null, '').messages({
                'string.base': 'Phone number must be a string'
            }),
            profileImage: Joi.string()
                .optional()
                .messages({
                    'string.base': 'Profile image must be a string'
                })
                .allow(null, '')
        })
};

const getMyProfile = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required().messages({
                'any.required': 'Authorization token is required'
            })
        })
        .unknown() // Allow other headers
};

const getUserProfile = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'ID is required'
        })
    })
};

const getUsers = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown()
};

const getUsersExcludingCustomers = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown()
};

const blockUser = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().required().messages({
            'any.required': 'ID is required'
        })
    })
};

const addUser = {
    [Segments.BODY]: Joi.object().keys({
        name: Joi.string().required().messages({
            'any.required': 'Name is required'
        }),
        email: Joi.string().email().required().messages({
            'string.email': 'Email must be a valid email address',
            'any.required': 'Email is required'
        }),
        phoneNumber: Joi.number().required().messages({
            'any.required': 'Phone number is required'
        }),
        role: Joi.string().required().messages({
            'any.required': 'System role is required'
        }),
        password: Joi.string()
            .min(8)
            .pattern(/(?=.*[a-z])/, 'lowercase')
            .pattern(/(?=.*[A-Z])/, 'uppercase')
            .pattern(/(?=.*[0-9])/, 'number')
            .pattern(/(?=.*[!@#$%^&*])/, 'special')
            .required()
            .messages({
                'string.min': 'Password must be at least 8 characters long',
                'string.pattern.name': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
                'any.required': 'Password is required'
            }),
        profileImage: Joi.string().optional().allow(null, '')
    })
};

const getSpecificUsers = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(), // Allows other headers

    [Segments.BODY]: Joi.object()
        .keys({
            warehouses: Joi.string().optional().allow(null, ''),
            branches: Joi.string().optional().allow(null, '')
        })
        .or('warehouses', 'branches') // Ensures at least one is provided
};

// const addBranchesOrWarehousesToUsers = {
//     [Segments.BODY]: Joi.object()
//         .keys({
//             branches: Joi.string().allow(null, '').optional(),
//             warehouses: Joi.string().allow(null, '').optional(),
//             userIds: Joi.array().items(Joi.string()).min(1).required().messages({
//                 'any.required': 'User IDs are required',
//                 'array.min': 'At least one user ID is required'
//             })
//         })
//         .or('branches', 'warehouses') // Ensures at least one is provided
// };

const changePassword = {
    [Segments.HEADERS]: Joi.object()
        .keys({
            authorization: Joi.string().required()
        })
        .unknown(),
    [Segments.BODY]: Joi.object().keys({
        userId: Joi.string().required().messages({
            'any.required': 'User ID is required'
        }),
        newPassword: Joi.string().required().messages({
            'any.required': 'New password is required'
        }),
        confirmPassword: Joi.string().required().messages({
            'any.required': 'Confirm password is required'
        })
    })
};

const UserValidator = {
    registerUserByEmail,
    loginWithEmail,
    updateUserProfile,
    getAllUsers,
    getUsers,
    getUsersExcludingCustomers,
    getSpecificUsers,
    getUserProfile,
    // addBranchesOrWarehousesToUsers,
    deleteAccount,
    deleteUser,
    updateMyProfile,
    updatePassword,
    changePassword,
    validOTP,
    verified,
    verifiedOTP,
    updateEmailPassword,
    createProfile,
    getMyProfile,
    sendOTPonEmail,
    blockUser,
    forgotPassword,
    addUser
};

module.exports = UserValidator;
