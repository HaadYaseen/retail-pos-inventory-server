/* eslint-disable no-prototype-builtins */
/* eslint-disable security/detect-object-injection */
const config = require('../config/config');
const MAIL_HANDLER = require('../mails/mails');
const OTP = require('../models/otp-model');
const UserServices = require('../services/user-services');
const { ErrorHandler } = require('../utils/error-handler');
const { randomNumberGenerate, isEmpty } = require('../utils/utils');
const { wrapAsync } = require('../utils/wrapAsync');
const jwt = require('jsonwebtoken');
const generateToken = require('../helpers/generate-token');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const bcrypt = require('bcrypt');
const User = require('../models/user-model');
const { be } = require('date-fns/locale');
// const Branch = require('../models/Branch');
// const Warehouse = require('../models/Warehouse');
// const User = require('../models/user-model');

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ status: true, data, message });
};

// Login with email, username, or phone number
const findAuthenticatedUser = async (identifier, password) => {
    const candidates = await UserServices.findUsersByAllFields(identifier, true);
    if (!candidates.length) throw new ErrorHandler(404, 'User account not found');
    for (const candidate of candidates) {
        if (candidate?.password && (await bcrypt.compare(password, candidate.password))) {
            return candidate;
        }
    }
    throw new ErrorHandler(400, 'Incorrect credentials');
};

// Login with email, username, or phone number
const loginWithEmail = wrapAsync(async (req, res) => {
    const { email, password } = res.locals.jsonReq;
    const user = await findAuthenticatedUser(email, password);
    if (user?.role !== CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN) {
        if (!user?.organization?.isActive) throw new ErrorHandler(400, 'Organization is not active');
        if (!user?.isActive && user?.isActive !== undefined) throw new ErrorHandler(400, 'User is not active');
    }
    // if (!(await user.matchPassword(password))) throw new ErrorHandler(400, 'Incorrect email or password');
    // if (!user.isVerified) {
    //     const otp = randomNumberGenerate(5);
    //     await OTP.deleteMany({ email });
    //     await OTP.create({ otp, email });
    //     MAIL_HANDLER.sendEmailToUserWithOTP(email, otp);
    //     throw new ErrorHandler(401, 'An OTP has been sent to your Email. Verify your email with OTP to login');
    // }
    const token = generateToken(user._id, user.role, user.organization, '3d');
    const userWithoutPassword = await UserServices.getUserById(user._id);
    sendResponse(res, { user: userWithoutPassword, token }, 'User logged in successfully');
});


const newLogin = wrapAsync(async (req, res) => {
    const { username, password } = res.locals.jsonReq;
    const user = await findAuthenticatedUser(username, password);
    const token = generateToken(user._id, user.role, user.organization, '3d');
    const userWithoutPassword = await UserServices.getUserById(user._id);
    sendResponse(res, { user: userWithoutPassword, token }, 'User logged in successfully');
});

// Register user by email
const registerUserByEmail = wrapAsync(async (req, res) => {
    const { name, email, password, systemRole, phoneNumber, profileImage } = res.locals.jsonReq;
    // const accountId = randomNumberGenerate(6);
    // const otp = randomNumberGenerate(5);

    // Only check for existing user if email is provided
    if (email && email.trim().length > 0) {
        let user = await UserServices.getUserByEmail(email, true);
        if (user) throw new ErrorHandler(401, 'User already exists');
    }

    const userToCreate = {
        name,
        password,
        plainPassword: password,
        systemRole: systemRole,
        addedBy: req?.user?._id,
        organization: req?.user?.organization?._id || req?.user?.organization,
    };

    // Only include optional fields if they are provided and have non-empty values
    if (email && email.trim().length > 0) {
        userToCreate.email = email.trim();
    }
    if (phoneNumber && phoneNumber.trim().length > 0) {
        userToCreate.phoneNumber = phoneNumber.trim();
    }
    if (profileImage && profileImage.trim().length > 0) {
        userToCreate.profileImage = profileImage;
    }

    const user = await UserServices.createUser(userToCreate);

    // await OTP.create({ otp, email });
    // MAIL_HANDLER.sendEmailToUserWithOTP(email, otp);

    sendResponse(res, user, 'Account created successfully');
});

// Send OTP on email
const sendOtpOnEmail = wrapAsync(async (req, res) => {
    const { email } = res.locals.jsonReq;
    const otp = randomNumberGenerate(5);

    const user = await UserServices.getUserByEmail(email, true);

    if (isEmpty(user)) throw new ErrorHandler(404, 'User account not found');

    await OTP.deleteMany({ email });
    await OTP.create({ otp, email });

    MAIL_HANDLER.sendEmailToUserWithOTP(email, otp);

    sendResponse(res, {}, 'OTP has been sent to your email');
});

// Verify OTP
const verifyOTP = wrapAsync(async (req, res) => {
    const { email, otp } = res.locals.jsonReq;

    const otpValid = await UserServices.getOTPByEmail(email, otp);
    if (!otpValid) throw new ErrorHandler(401, 'OTP could not be verified, please try again');

    const user = await UserServices.getUserByEmail(email, true);
    await UserServices.updateUserById(user._id, { isVerified: true });
    const token = generateToken(user._id, user.role, user.organization, '3d');

    await OTP.deleteOne({ _id: otpValid._id });

    const userWithoutPassword = await UserServices.getUserById(user._id);
    sendResponse(res, { user: userWithoutPassword, token }, 'User account verified successfully');
});

const forgotPassword = wrapAsync(async (req, res) => {
    const { email, otp, newPassword } = res.locals.jsonReq;
    const otpValid = await UserServices.getOTPByEmail(email, otp);
    if (!otpValid) throw new ErrorHandler(401, 'OTP could not be verified, please try again');

    const user = await UserServices.getUserByEmail(email, true);
    const updatedUser = await UserServices.updateUserById(user._id, {
        password: newPassword,
        plainPassword: newPassword
    });
    // await UserServices.updateUserById(user._id, { isVerified: true });
    const token = generateToken(updatedUser._id, updatedUser.role, updatedUser.organization, '3d');

    await OTP.deleteOne({ _id: otpValid._id });

    const userWithoutPassword = await UserServices.getUserById(user._id);
    sendResponse(res, { user: userWithoutPassword, token }, 'Your password has been updated successfully. Login to continue');
});

// Update email password
const updateEmailPassword = wrapAsync(async (req, res) => {
    const { password } = res.locals.jsonReq;
    const { user } = req;

    const updatedUser = await UserServices.updateUserById(user._id, {
        password: password,
        plainPassword: password
    });
    if (!updatedUser) throw new ErrorHandler(404, 'User does not exist');

    const userWithoutPassword = await UserServices.getUserById(user._id);
    sendResponse(res, userWithoutPassword, 'Password updated successfully');
});

// Update profile
const updateProfile = wrapAsync(async (req, res) => {
    const userData = res.locals.jsonReq;
    const userId = req.params.id;
    console.log('userData:', userData);
    console.log('userId:', userId);
    if (req.user._id.toString() !== userId && req.user.role !== CONSTANT_ENUM.USER_ROLE.ADMIN) {
        throw new ErrorHandler(403, 'You are not authorized to update this profile');
    }
    const existingUser = await UserServices.getUserById(userId);
    console.log('existingUser:', existingUser);
    if (!existingUser) throw new ErrorHandler(404, 'User not found');

    // Prepare the update data
    const updateData = {
        name: userData.name,
        systemRole: userData.systemRole,
    };

    // Only include optional fields if they are provided and have non-empty values
    if (userData.email && userData.email.trim().length > 0) {
        updateData.email = userData.email.trim();
    }
    if (userData.phoneNumber && userData.phoneNumber.trim().length > 0) {
        updateData.phoneNumber = userData.phoneNumber.trim();
    }
    if (userData.profileImage && userData.profileImage.trim().length > 0) {
        updateData.profileImage = userData.profileImage;
    }

    const updatedUser = await UserServices.updateUserById(userId, updateData);
    sendResponse(res, updatedUser, 'User profile updated successfully');
});

const updatePassword = wrapAsync(async (req, res) => {
    const { oldPassword, newPassword } = res.locals.jsonReq;
    const { user } = req;
    const matchPassword = await bcrypt.compare(oldPassword, user.password);
    if (!matchPassword) throw new ErrorHandler(400, 'Old password does not match');
    const updatedUser = await UserServices.updateUserById(user._id, {
        password: newPassword,
        plainPassword: newPassword
    }, { new: true });

    const userWithoutPassword = await UserServices.getUserById(updatedUser._id);
    sendResponse(res, userWithoutPassword, 'User updated successfully');
});

const changePassword = wrapAsync(async (req, res) => {
    const { userId, newPassword, confirmPassword } = res.locals.jsonReq;
    if (newPassword !== confirmPassword) throw new ErrorHandler(400, 'Passwords do not match');

    const encryptedPassword = await bcrypt.hash(newPassword, 10);
    const updatedUser = await User.findByIdAndUpdate(userId, {
        password: encryptedPassword,
        plainPassword: newPassword
    }, { new: true });
    sendResponse(res, updatedUser, 'User updated successfully');
});

// Get user profile
const getMyProfile = wrapAsync(async (req, res) => {
    const { user } = req;
    const userWithoutPassword = await UserServices.getUserById(user._id);
    sendResponse(res, userWithoutPassword, 'User found successfully');
});

// Delete my account
const deleteMyAccount = wrapAsync(async (req, res) => {
    const { status } = res.locals.jsonReq;
    const { user } = req;

    const updatedUser = await UserServices.updateUserById(user._id, {
        isDeleted: status,
        deleteDate: new Date()
    });

    const userWithoutPassword = await UserServices.getUserById(updatedUser._id);
    sendResponse(res, userWithoutPassword, 'Your account has been deleted successfully');
});

// Admin Routes
const getAllUsers = wrapAsync(async (req, res) => {
    const { user } = req;
    let filter = {};
    if (user?.role !== CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN) {
        filter = {
            organization: user?.organization?._id
        }
    }
    const users = await UserServices.getAllUsers(filter);
    sendResponse(res, users, '');
});

const getUsersExcludingCustomers = wrapAsync(async (req, res) => {
    const { user } = req;
    let filter = {
        role: { $ne: CONSTANT_ENUM.USER_ROLE.CUSTOMER }
    };
    if (user?.role !== CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN) {
        filter.organization = user?.organization?._id;
    }
    const users = await UserServices.getAllUsers(filter);
    sendResponse(res, users, 'Users retrieved successfully (excluding customers)');
});

const getUserProfile = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = await UserServices.getUserById(id);
    sendResponse(res, user, 'User found successfully');
});

const deleteUser = wrapAsync(async (req, res) => {
    // const { status } = res.locals.jsonReq;
    const { id } = req.params;

    await User.findByIdAndDelete(id);

    // const userWithoutPassword = await UserServices.getUserById(updatedUser._id);
    sendResponse(res, {}, 'User account deleted successfully');
});

const dropUserCollection = wrapAsync(async (req, res) => {
    const result = await UserServices.dropUserCollection();
    sendResponse(res, result, 'Collection dropped successfully');
});

const getUserFromToken = wrapAsync(async (req, res) => {
    const { token } = req.body;

    if (!token) throw new ErrorHandler(404, 'Token not found');

    const decoded = jwt.verify(token, config.server.jwtSecretKey);
    let user = await UserServices.getUserById(decoded.id, true);

    if (!user) throw new ErrorHandler(404, 'User not found');

    user = await UserServices.updateUserById(user._id, { lastVisit: new Date() });
    const userWithoutPassword = await UserServices.getUserById(user._id);
    sendResponse(res, userWithoutPassword, 'Token Verified');
});

const blockUser = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const updatedUser = await UserServices.blockUser(id);
    const userWithoutPassword = await UserServices.getUserById(updatedUser._id);
    sendResponse(res, userWithoutPassword, 'User blocked successfully');
});

const getSpecificUsers = wrapAsync(async (req, res) => {
    const { warehouse, branch } = res.locals.jsonReq;

    const query = warehouse ? { warehouse: { $in: warehouse } } : { branch: { $in: branch } };

    const users = await UserServices.getSpecificUsers(query);
    sendResponse(res, users, '');
});

module.exports = {
    registerUserByEmail,
    sendOtpOnEmail,
    verifyOTP,
    updateEmailPassword,
    loginWithEmail,
    updateProfile,
    getAllUsers,
    getUsersExcludingCustomers,
    getUserProfile,
    deleteUser,
    dropUserCollection,
    getUserFromToken,
    getMyProfile,
    deleteMyAccount,
    blockUser,
    updatePassword,
    forgotPassword,
    getSpecificUsers,
    changePassword
};
