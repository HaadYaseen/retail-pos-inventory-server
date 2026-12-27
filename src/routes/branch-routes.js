const express = require('express');
const branchRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const BranchValidator = require('../request-schemas/branch-schema.js');
const BranchController = require('../controllers/branch-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_BRANCH: '/create',
    UPDATE_BRANCH: '/update/:id',
    DELETE_BRANCH: '/delete/:id',
    GET_BRANCH: '/get/:id',
    GET_ALL_BRANCHES: '/all'
};

// Get a branch by ID
branchRouter.get(
    API.GET_BRANCH,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.branches),
    audit,
    celebrate(BranchValidator.getBranch),
    BranchController.getBranch
);

// Create a new branch
branchRouter.post(API.CREATE_BRANCH, checkAuth, authorizePermissions(PERMISSION_SCOPES.branches), audit, celebrate(BranchValidator.createBranch), BranchController.createBranch);

// Update a branch by ID
branchRouter.put(API.UPDATE_BRANCH, checkAuth, authorizePermissions(PERMISSION_SCOPES.branches), audit, celebrate(BranchValidator.updateBranch), BranchController.updateBranch);

// Delete a branch by ID
branchRouter.delete(API.DELETE_BRANCH, checkAuth, checkObjectId, authorizePermissions(PERMISSION_SCOPES.branches), audit, celebrate(BranchValidator.deleteBranch), BranchController.deleteBranch);

// Get all branches. PUT is kept for the existing frontend thunk; GET is used by quick actions.
const listBranches = [
    checkAuth,
    authorizePermissions(
        PERMISSION_SCOPES.branches,
        PERMISSION_SCOPES.sales,
        PERMISSION_SCOPES.stocks,
        PERMISSION_SCOPES.invoices,
        PERMISSION_SCOPES.dashboard
    ),
    audit,
    celebrate(BranchValidator.getAllBranches),
    BranchController.getAllBranches
];
branchRouter.put(API.GET_ALL_BRANCHES, ...listBranches);
branchRouter.get(API.GET_ALL_BRANCHES, ...listBranches);

module.exports = branchRouter;
