const express = require('express');
const subcategoryRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const SubcategoryValidator = require('../request-schemas/subcategory-schema.js');
const SubcategoryController = require('../controllers/subcategory-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_SUBCATEGORY: '/create',
    UPDATE_SUBCATEGORY: '/update/:id',
    DELETE_SUBCATEGORY: '/delete/:id',
    GET_SUBCATEGORY: '/get/:id',
    GET_ALL_SUBCATEGORIES: '/all'
};

// Get a subcategory by ID
subcategoryRouter.get(
    API.GET_SUBCATEGORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.sub_categories),
    audit,
    celebrate(SubcategoryValidator.getSubcategory),
    SubcategoryController.getSubcategory
);

// Create a new subcategory
subcategoryRouter.post(
    API.CREATE_SUBCATEGORY,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.sub_categories),
    audit,
    celebrate(SubcategoryValidator.createSubcategory),
    SubcategoryController.createSubcategory
);

// Update a subcategory by ID
subcategoryRouter.put(
    API.UPDATE_SUBCATEGORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.sub_categories),
    audit,
    celebrate(SubcategoryValidator.updateSubcategory),
    SubcategoryController.updateSubcategory
);

// Delete a subcategory by ID
subcategoryRouter.delete(
    API.DELETE_SUBCATEGORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.sub_categories),
    audit,
    celebrate(SubcategoryValidator.deleteSubcategory),
    SubcategoryController.deleteSubcategory
);

// Get all subcategories
subcategoryRouter.put(
    API.GET_ALL_SUBCATEGORIES,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.sub_categories),
    audit,
    celebrate(SubcategoryValidator.getAllSubcategories),
    SubcategoryController.getAllSubcategories
);

module.exports = subcategoryRouter;
