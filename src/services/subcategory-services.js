const Subcategory = require('../models/subcategory-model');

const createSubcategory = async (postData) => {
    return await Subcategory.create(postData);
};

const getAllSubcategories = async ({ filter = {}, page = 1, limit = 10, search = '', category = '', sortBy = 'createdAt', sortOrder = 'desc' }) => {
    // Build search query - only search by name
    let searchQuery = {};
    if (search) {
        searchQuery = {
            name: { $regex: search, $options: 'i' }
        };
    }

    // Build category filter
    let categoryFilter = {};
    if (category) {
        categoryFilter.category = category;
    }

    // Combine filters
    const finalFilter = { 
        ...filter, 
        isDeleted: false, 
        ...searchQuery,
        ...categoryFilter
    };
    
    // Calculate pagination
    const skip = (page - 1) * limit;
    
    // Get total count for pagination
    const totalSubcategories = await Subcategory.countDocuments(finalFilter);
    
    // Build sort criteria
    const sortCriteria = {};
    sortCriteria[sortBy] = sortOrder === 'asc' ? 1 : -1;
    
    // Build query with pagination
    const query = Subcategory.find(finalFilter)
        .populate({
            path: 'category',
            select: 'name description'
        })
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

    const subcategories = await query.exec();
    
    return {
        subcategories,
        pagination: {
            total: totalSubcategories,
            page,
            limit,
            totalPages: Math.ceil(totalSubcategories / limit),
            hasNext: page < Math.ceil(totalSubcategories / limit),
            hasPrev: page > 1
        },
        filters: {
            applied: {
                search: search || '',
                category: category || '',
                sortBy,
                sortOrder
            },
            totalResults: totalSubcategories
        }
    };
};

const getSubcategoryById = async (id) => {
    return await Subcategory.findById(id)
        .populate('category')
        .lean();
};

const getSubcategory = async (filter = {}) => {
    return await Subcategory.findOne({ ...filter })
        .populate('category')
        .lean();
};

const updateSubcategoryById = async (id, update) => {
    return await Subcategory.findByIdAndUpdate(id, update, { new: true })
        .populate('category')
        .lean();
};

const deleteSubcategoryById = async (id) => {
    return await Subcategory.findByIdAndDelete(id);
};

const SubcategoryServices = {
    createSubcategory,
    getAllSubcategories,
    getSubcategoryById,
    getSubcategory,
    updateSubcategoryById,
    deleteSubcategoryById
};

module.exports = SubcategoryServices;
