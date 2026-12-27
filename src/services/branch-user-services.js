const BranchUser = require('../models/BranchUser');

const createBranchUser = async (postData) => {
    return await BranchUser.create(postData);
};

const getAllBranchUsers = async (filter = {}) => {
    const branchUsers = await BranchUser.find(filter).populate('userType').lean();
    return branchUsers;
};

const getBranchUser = async (filter) => await BranchUser.findOne(filter).populate('userType').lean();

const updateBranchUserByID = async (id, update) => {
    return await BranchUser.findByIdAndUpdate(id, update, { new: true }).populate('userType').lean();
};

const deleteBranchUserByID = async (id) => await BranchUser.findByIdAndDelete(id);

const BranchUserServices = {
    createBranchUser,
    getAllBranchUsers,
    updateBranchUserByID,
    getBranchUser,
    deleteBranchUserByID
};

module.exports = BranchUserServices;
