const express = require('express');
const userRouter = express.Router();
const audit = require('../middleware/audit');
const { celebrate } = require('celebrate');
const UserController = require('../controllers/user-controllers');
const UserValidator = require('../request-schemas/user-schema.js');
const checkAuth = require('../middleware/check-auth.js');
const authorizedRoles = require('../middleware/authorized-roles.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const checkObjectId = require('../helpers/check-object-id');
const checkResourceExists = require('../middleware/check-resource-exists.js');

const API = {
    //user routes
    REGISTER_EMAIL_USER: '/register', //tested
    SEND_OTP_ON_EMAIL: '/send/otp/email', //tested
    VERIFY_OTP: '/verify-otp', //tested
    LOGIN_EMAIL: '/login/email',
    UPDATE_EMAIL_PASSWORD: '/update/password', //user update his own password // different from forgot password api //tested //products-crud
    CHANGE_PASSWORD: '/change-password', //user update his own password // different from forgot password api //tested //products-crud
    UPDATE_MY_PROFILE: '/profile', //user update his own profile //password update not allowed //tested
    GET_MY_PROFILE: '/profile', //user get his own profile //tested
    DELETE_MY_ACCOUNT: '/delete-account', //user delete his own account //tested
    FORGOT_PASSWORD: '/forgot-password', // otp based verification for password reset //tested
    GET_SPECIFIC_USERS: '/specific',
    // ADD_BRANCHES_WAREHOUSES: '/add/branches-warehouses',
    // admin routes
    GET_USER: '/get/:id', // admin get user by id //tested
    GET_ALL_USERS: '/',
    GET_USERS_EXCLUDING_CUSTOMERS: '/non-customers', // get users excluding customers
    UPDATE_USER: '/edit/:id', //admin update user // api works but has an error when given wrong password
    DELETE_USER: '/delete/:id', //admin delete user //tested
    BLOCK_USER: '/block/:id', //admin block user //tested
    UPDATE_USER_PASSWORD: '/update/password/:id', //admin update user password //tested
    DROP_COLLECTION: '/drop',
    DECODE_TOKEN: '/token'
    // ADD_USER: '/addUser'
};

userRouter.post(API.REGISTER_EMAIL_USER, audit, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN, CONSTANT_ENUM.USER_ROLE.ADMIN]), UserController.registerUserByEmail);

userRouter.post(API.DECODE_TOKEN, UserController.getUserFromToken);

userRouter.get(
    API.GET_ALL_USERS,
    audit,
    checkAuth,
    celebrate(UserValidator.getUsers),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN,
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER
    ]),
    UserController.getAllUsers
);

userRouter.get(
    API.GET_USERS_EXCLUDING_CUSTOMERS,
    audit,
    checkAuth,
    celebrate(UserValidator.getUsersExcludingCustomers),
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER
    ]),
    UserController.getUsersExcludingCustomers
);

userRouter.get(API.GET_USER, audit, checkAuth, celebrate(UserValidator.getUserProfile), authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), UserController.getUserProfile);

userRouter.put(API.FORGOT_PASSWORD, audit, celebrate(UserValidator.forgotPassword), UserController.forgotPassword);

userRouter.put(API.SEND_OTP_ON_EMAIL, audit, celebrate(UserValidator.sendOTPonEmail), UserController.sendOtpOnEmail);

userRouter.put(API.VERIFY_OTP, audit, celebrate(UserValidator.verifiedOTP), UserController.verifyOTP);

userRouter.put(API.UPDATE_EMAIL_PASSWORD, audit, checkAuth, celebrate(UserValidator.updatePassword), authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), UserController.updatePassword);

userRouter.put(API.CHANGE_PASSWORD, audit, checkAuth, celebrate(UserValidator.changePassword), UserController.changePassword);

userRouter.post(API.LOGIN_EMAIL, audit, celebrate(UserValidator.loginWithEmail), UserController.loginWithEmail);

userRouter.put(
    API.UPDATE_USER,
    audit,
    checkAuth,
    checkObjectId,
    celebrate(UserValidator.updateUserProfile),
    checkResourceExists('User'),
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]),
    UserController.updateProfile
);

userRouter.put(API.UPDATE_MY_PROFILE, audit, checkAuth, celebrate(UserValidator.updateMyProfile), UserController.updateProfile);

userRouter.get(API.GET_MY_PROFILE, audit, checkAuth, celebrate(UserValidator.getMyProfile), UserController.getMyProfile);

userRouter.put(API.DELETE_MY_ACCOUNT, audit, checkAuth, celebrate(UserValidator.deleteAccount), UserController.deleteMyAccount);

userRouter.put(API.DELETE_USER, audit, checkAuth, checkObjectId, celebrate(UserValidator.deleteUser), authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), UserController.deleteUser);

userRouter.put(API.BLOCK_USER, audit, checkAuth, checkObjectId, authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), celebrate(UserValidator.blockUser), UserController.blockUser);

userRouter.put(API.UPDATE_USER_PASSWORD, audit, checkAuth, checkObjectId, authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), celebrate(UserValidator.updatePassword), UserController.updatePassword);

userRouter.post(API.DROP_COLLECTION, audit, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), UserController.dropUserCollection);

// userRouter.post(API.ADD_USER, audit, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), celebrate(UserValidator.addUser), UserController.addUser);

userRouter.put(API.GET_SPECIFIC_USERS, audit, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]), celebrate(UserValidator.getSpecificUsers), UserController.getSpecificUsers);

// userRouter.put(
//     API.ADD_BRANCHES_WAREHOUSES,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]),
//     celebrate(UserValidator.addBranchesOrWarehousesToUsers),
//     UserController.addBranchesOrWarehousesToUsers
// );

module.exports = userRouter;
