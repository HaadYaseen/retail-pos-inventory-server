const User = require('../models/user-model');
const BranchServices = require('../services/branch-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

// Add a new branch
const createBranch = wrapAsync(async (req, res) => {
    const { name, location, contact } = res.locals.jsonReq;
    const user = req.user;
    
    const branch = await BranchServices.createBranch({
        name,
        location,
        contact,
        addedBy: user._id,
        organization: user.organization
    });
    
    sendResponse(res, branch, 'Branch added successfully');
});

// Update a branch
const updateBranch = wrapAsync(async (req, res) => {
    const { name, location, contact } = res.locals.jsonReq;
    const { id } = req.params;
    const user = req.user;

    // First check if branch exists and belongs to user's organization
    const existingBranch = await BranchServices.getBranchById(id);
    if (!existingBranch) throw new ErrorHandler(404, 'Branch not found');
    
    validateOrganizationOwnership(user, existingBranch);

    const branch = await BranchServices.updateBranchById(
        id,
        {
            name,
            location,
            contact
        }
    );

    sendResponse(res, branch, 'Branch updated successfully');
});

// Delete a branch
const deleteBranch = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    
    const branch = await BranchServices.getBranchById(id);
    if (!branch) throw new ErrorHandler(404, 'Branch not found');
    
    validateOrganizationOwnership(user, branch);
    
    const updatedBranch = await BranchServices.deleteBranchById(id);
    sendResponse(res, updatedBranch, 'Branch deleted successfully');
});

// Get all branches
const getAllBranches = wrapAsync(async (req, res) => {
    const user = req.user;
    
    const organizationFilter = createOrganizationFilter(user);
    const branches = await BranchServices.getAllBranches(organizationFilter);
    if (!branches) throw new ErrorHandler(404, 'Branches not found');

    sendResponse(res, branches, '');
});

// Get a branch
const getBranch = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const branch = await BranchServices.getBranchById(id);
    if (!branch) throw new ErrorHandler(404, 'Branch not found');
    
    validateOrganizationOwnership(user, branch);

    sendResponse(res, branch, '');
});

module.exports = {
    createBranch,
    updateBranch,
    deleteBranch,
    getAllBranches,
    getBranch
};
