const User = require('../models/user-model');
const OTP = require('../models/otp-model');

const publicUserProjection = { password: 0, plainPassword: 0 };
const authUserProjection = {};

const createUser = async (postData) => await User.create(postData);

const getUserByEmail = async (email, includePassword = false) => {
    const projection = includePassword ? authUserProjection : publicUserProjection;
    return await User.findOne({ email }, projection).populate('organization').populate('systemRole').lean();
};

// sort by createdAt
const getAllUsers = async (filter) => await User.find(filter, publicUserProjection).populate('organization').populate('systemRole').sort({ createdAt: -1 }).lean();

const getNumberOfUsers = async (filter = {}) => await User.countDocuments(filter);

const getUser = async (filter, includePassword = false) => {
    const projection = includePassword ? authUserProjection : publicUserProjection;
    return await User.findOne({ ...filter }, projection)
        .populate('organization')
        .populate('systemRole')
        .lean();
};

// services/user-services.js
const updateUserById = (id, updateData) =>
    User.findByIdAndUpdate(id, { $set: updateData }, { new: true, runValidators: true, projection: publicUserProjection }).populate('organization').populate('systemRole').lean();

// const updateUserById = async (id, updateData) => await User.findByIdAndUpdate(id, { ...updateData }, { new: true }).lean();

const updateUserByEmail = async (email, updateData) => await User.findOneAndUpdate({ email }, { ...updateData }, { new: true, projection: publicUserProjection }).lean();

const getUserById = async (id, includePassword = false) => {
    const projection = includePassword ? authUserProjection : publicUserProjection;
    return await User.findOne({ _id: id }, projection).populate('organization').populate('systemRole').lean();
};

const getOTPByEmail = async (email, otp) => await OTP.findOne({ email, otp });

const dropUserCollection = async () => {
    await User.db.syncIndexes();
    await User.collection.drop();
};

const blockUser = async (id) => await User.findByIdAndUpdate(id, { isBlocked: true });

const getSpecificUsers = async (filter) => {
    return await User.find(filter, publicUserProjection).sort({ createdAt: -1 }).lean();
};



const getUserByAllFields = async (username, includePassword = false) => {
    const projection = includePassword ? authUserProjection : publicUserProjection;
    return await User.findOne({ $or: [{ username }, { email: username }, { phoneNumber: username }] }, projection)
        .populate('organization')
        .populate('systemRole')
        .lean();
};

const findUsersByAllFields = async (username, includePassword = false) => {
    const projection = includePassword ? authUserProjection : publicUserProjection;
    return await User.find({ $or: [{ username }, { email: username }, { phoneNumber: username }] }, projection)
        .populate('organization')
        .populate('systemRole')
        .lean();
};

const UserServices = {
    createUser,
    getUserByEmail,
    getAllUsers,
    getNumberOfUsers,
    getUser,
    updateUserById,
    updateUserByEmail,
    getUserById,
    getOTPByEmail,
    dropUserCollection,
    blockUser,
    getSpecificUsers,
    getUserByAllFields,
    findUsersByAllFields
};

module.exports = UserServices;
