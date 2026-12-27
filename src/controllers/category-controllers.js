const CategoryServices = require('../services/category-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

// Add a new category
const createCategory = wrapAsync(async (req, res) => {
    const { name } = res.locals.jsonReq;
    const user = req.user;
    
    const category = await CategoryServices.createCategory({
        name,
        addedBy: user._id,
        organization: user.organization
    });
    
    sendResponse(res, category, 'Category added successfully');
});

// Update a category
const updateCategory = wrapAsync(async (req, res) => {
    const { name } = res.locals.jsonReq;
    const { id } = req.params;
    const user = req.user;

    // First check if category exists and belongs to user's organization
    const existingCategory = await CategoryServices.getCategoryById(id);
    if (!existingCategory) throw new ErrorHandler(404, 'Category not found');
    
    validateOrganizationOwnership(user, existingCategory);

    const category = await CategoryServices.updateCategoryById(
        id,
        { name }
    );

    sendResponse(res, category, 'Category updated successfully');
});

// Delete a category
const deleteCategory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    
    const category = await CategoryServices.getCategoryById(id);
    if (!category) throw new ErrorHandler(404, 'Category not found');
    
    validateOrganizationOwnership(user, category);
    
    const deletedCategory = await CategoryServices.deleteCategoryById(id);
    sendResponse(res, deletedCategory, 'Category deleted successfully');
});

// Get all categories
const getAllCategories = wrapAsync(async (req, res) => {
    const user = req.user;
    const { 
        page = 1, 
        limit = 10, 
        search = '', 
        sortBy = 'createdAt', 
        sortOrder = 'desc' 
    } = res.locals.jsonReq || {};
    
    const organizationFilter = createOrganizationFilter(user);
    const result = await CategoryServices.getAllCategories({
        filter: organizationFilter,
        page,
        limit,
        search,
        sortBy,
        sortOrder
    });
    
    if (!result) throw new ErrorHandler(404, 'Categories not found');

    sendResponse(res, result, '');
});

// Get a category
const getCategory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const category = await CategoryServices.getCategoryById(id);
    if (!category) throw new ErrorHandler(404, 'Category not found');
    
    validateOrganizationOwnership(user, category);

    sendResponse(res, category, '');
});

module.exports = {
    createCategory,
    updateCategory,
    deleteCategory,
    getAllCategories,
    getCategory
};
