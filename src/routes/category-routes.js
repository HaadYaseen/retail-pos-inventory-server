const express = require('express');
const categoryRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const CategoryValidator = require('../request-schemas/category-schema.js');
const CategoryController = require('../controllers/category-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_CATEGORY: '/create',
    UPDATE_CATEGORY: '/update/:id',
    DELETE_CATEGORY: '/delete/:id',
    GET_CATEGORY: '/get/:id',
    GET_ALL_CATEGORIES: '/all'
};

// Get a category by ID
categoryRouter.get(
    API.GET_CATEGORY,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.categories),
    audit,
    celebrate(CategoryValidator.getCategory),
    CategoryController.getCategory
);

// Create a new category
categoryRouter.post(
    API.CREATE_CATEGORY, 
    checkAuth, 
    authorizePermissions(PERMISSION_SCOPES.categories), 
    audit, 
    celebrate(CategoryValidator.createCategory), 
    CategoryController.createCategory
);

// Update a category by ID
categoryRouter.put(
    API.UPDATE_CATEGORY, 
    checkAuth, 
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.categories), 
    audit, 
    celebrate(CategoryValidator.updateCategory), 
    CategoryController.updateCategory
);

// Delete a category by ID
categoryRouter.delete(
    API.DELETE_CATEGORY, 
    checkAuth, 
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.categories), 
    audit, 
    celebrate(CategoryValidator.deleteCategory), 
    CategoryController.deleteCategory
);

// Get all categories
categoryRouter.put(
    API.GET_ALL_CATEGORIES,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.categories),
    audit,
    celebrate(CategoryValidator.getAllCategories),
    CategoryController.getAllCategories
);

module.exports = categoryRouter;
