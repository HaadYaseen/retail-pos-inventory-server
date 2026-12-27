// const Category = require('../models/Category');
const Category = require('../models/category-model');

const createCategory = async (postData) => {
    return await Category.create(postData);
};

const getAllCategories = async ({ filter = {}, page = 1, limit = 10, search = '', sortBy = 'createdAt', sortOrder = 'desc' }) => {
    // Build search query - only search by name
    let searchQuery = {};
    if (search) {
        searchQuery = {
            name: { $regex: search, $options: 'i' }
        };
    }

    // Combine filters
    const finalFilter = { 
        ...filter, 
        isDeleted: false, 
        ...searchQuery 
    };
    
    // Calculate pagination
    const skip = (page - 1) * limit;
    
    // Get total count for pagination
    const totalCategories = await Category.countDocuments(finalFilter);
    
    // Build sort criteria
    const sortCriteria = {};
    sortCriteria[sortBy] = sortOrder === 'asc' ? 1 : -1;
    
    // Build query with pagination
    const query = Category.find(finalFilter)
        .populate({
            path: 'addedBy',
            select: 'name email'
        })
        .populate({
            path: 'organization',
            select: 'organizationName'
        })
        .sort(sortCriteria)
        .skip(skip)
        .limit(limit)
        .lean({ virtuals: true });

    const categories = await query.exec();
    
    return {
        categories,
        pagination: {
            total: totalCategories,
            page,
            limit,
            totalPages: Math.ceil(totalCategories / limit),
            hasNext: page < Math.ceil(totalCategories / limit),
            hasPrev: page > 1
        },
        filters: {
            applied: {
                search: search || '',
                sortBy,
                sortOrder
            },
            totalResults: totalCategories
        }
    };
};

const getCategoryById = async (id) => await Category.findById(id).lean();

const getCategory = async (filter) => await Category.findOne({ ...filter }).lean();

const updateCategoryById = async (id, update) => {
    return await Category.findByIdAndUpdate(id, update, { new: true }).lean();
};

const deleteCategoryById = async (id) => {
    return await Category.findByIdAndDelete(id);
};

const CategoryServices = {
    createCategory,
    getAllCategories,
    getCategoryById,
    getCategory,
    updateCategoryById,
    deleteCategoryById
};

module.exports = CategoryServices;
