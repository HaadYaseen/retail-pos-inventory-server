const SubcategoryServices = require('../services/subcategory-services');
const CategoryServices = require('../services/category-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

// Add a new subcategory
const createSubcategory = wrapAsync(async (req, res) => {
    const { name, category } = res.locals.jsonReq;
    const user = req.user;
    
    // Validate that the category belongs to the user's organization
    const categoryData = await CategoryServices.getCategoryById(category);
    if (!categoryData) throw new ErrorHandler(404, 'Category not found');
    validateOrganizationOwnership(user, categoryData);
    
    const subcategory = await SubcategoryServices.createSubcategory({
        name,
        category,
        addedBy: user._id,
        organization: user.organization
    });
    
    sendResponse(res, subcategory, 'Subcategory added successfully');
});

// Update a subcategory
const updateSubcategory = wrapAsync(async (req, res) => {
    const { name, category } = res.locals.jsonReq;
    const { id } = req.params;
    const user = req.user;

    // First check if subcategory exists and belongs to user's organization
    const existingSubcategory = await SubcategoryServices.getSubcategoryById(id);
    if (!existingSubcategory) throw new ErrorHandler(404, 'Subcategory not found');
    
    validateOrganizationOwnership(user, existingSubcategory);

    // If category is being updated, validate that the new category belongs to the user's organization
    if (category) {
        const categoryData = await CategoryServices.getCategoryById(category);
        if (!categoryData) throw new ErrorHandler(404, 'Category not found');
        validateOrganizationOwnership(user, categoryData);
    }

    const subcategory = await SubcategoryServices.updateSubcategoryById(
        id,
        {
            name,
            category
        }
    );

    sendResponse(res, subcategory, 'Subcategory updated successfully');
});

// Delete a subcategory
const deleteSubcategory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    
    const subcategory = await SubcategoryServices.getSubcategoryById(id);
    if (!subcategory) throw new ErrorHandler(404, 'Subcategory not found');
    
    validateOrganizationOwnership(user, subcategory);
    
    const deletedSubcategory = await SubcategoryServices.deleteSubcategoryById(id);
    sendResponse(res, deletedSubcategory, 'Subcategory deleted successfully');
});

// Get all subcategories
const getAllSubcategories = wrapAsync(async (req, res) => {
    const user = req.user;
    const { 
        page = 1, 
        limit = 10, 
        search = '', 
        category = '',
        sortBy = 'createdAt', 
        sortOrder = 'desc' 
    } = res.locals.jsonReq || {};
    
    const organizationFilter = createOrganizationFilter(user);
    const result = await SubcategoryServices.getAllSubcategories({
        filter: organizationFilter,
        page,
        limit,
        search,
        category,
        sortBy,
        sortOrder
    });
    
    if (!result) throw new ErrorHandler(404, 'Subcategories not found');

    sendResponse(res, result, '');
});

// Get a subcategory
const getSubcategory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const subcategory = await SubcategoryServices.getSubcategoryById(id);
    if (!subcategory) throw new ErrorHandler(404, 'Subcategory not found');
    
    validateOrganizationOwnership(user, subcategory);

    sendResponse(res, subcategory, '');
});

module.exports = {
    createSubcategory,
    updateSubcategory,
    deleteSubcategory,
    getAllSubcategories,
    getSubcategory
};
