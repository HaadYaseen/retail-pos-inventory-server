const Branch = require('../models/branch-model');

const createBranch = async (postData) => {
    return await Branch.create(postData);
};

const getAllBranches = async (filter = {}) => {
    const branches = await Branch.find(filter).sort({ createdAt: -1 }).lean();
    return branches;
};

const getBranchById = async (id) => await Branch.findById(id).lean();

const updateBranchById = async (id, update) => {
    return await Branch.findByIdAndUpdate(id, update, { new: true }).lean();
};

const deleteBranchById = async (id) => {
    await Branch.findByIdAndDelete(id);
};

const BranchServices = {
    createBranch,
    getAllBranches,
    getBranchById,
    updateBranchById,
    deleteBranchById
};

module.exports = BranchServices;
