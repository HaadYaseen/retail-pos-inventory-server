const Product = require('../models/product-model');

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const createProduct = async (postData) => {
    const product = await Product.create(postData);
    const populatedProduct = await Product.findById(product._id).populate('categories').populate('subcategories').populate('barcode').lean();
    return populatedProduct;
};

const getAllProducts = async ({ filter = {}, page = 1, limit = 10, search = '', sortBy = 'createdAt', sortOrder = 'desc' }) => {
    // Build search query - only search by name and description
    let searchQuery = {};
    const searchTrim = typeof search === 'string' ? search.trim() : '';
    if (searchTrim) {
        const safe = escapeRegex(searchTrim);
        searchQuery = {
            $or: [{ name: { $regex: safe, $options: 'i' } }, { description: { $regex: safe, $options: 'i' } }]
        };
    }

    // Build category and subcategory filters
    let categoryFilter = {};
    if (filter.categories) {
        categoryFilter.categories = filter.categories;
    }
    if (filter.subcategories) {
        categoryFilter.subcategories = filter.subcategories;
    }

    // Combine filters
    const finalFilter = {
        ...filter,
        isStandalone: false, // Ensure only products with variants
        isDeleted: false,
        ...searchQuery,
        ...categoryFilter
    };

    // Ensure isStandalone is not overridden
    finalFilter.isStandalone = false;

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get total count for pagination
    const totalProducts = await Product.countDocuments(finalFilter);

    // Build sort criteria
    const sortCriteria = {};
    sortCriteria[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Build query with pagination and deep population
    const query = Product.find(finalFilter)
        .populate({
            path: 'categories',
            select: 'name description'
        })
        .populate({
            path: 'subcategories',
            select: 'name description',
            populate: {
                path: 'category',
                select: 'name'
            }
        })
        .populate({
            path: 'barcode',
            select: 'barcodeNumber'
        })
        .populate({
            path: 'addedBy',
            select: 'name email'
        })
        .populate({
            path: 'organization',
            select: 'organizationName'
        })
        .populate({
            path: 'variants',
            select: 'size design length width unit purchasePrice salePrice colour material media',
            populate: [
                {
                    path: 'barcode',
                    select: 'barcodeNumber'
                },
                {
                    path: 'addedBy',
                    select: 'name email'
                }
            ]
        })
        .sort(sortCriteria)
        .skip(skip)
        .limit(limit)
        .lean({ virtuals: true });

    const products = await query.exec();

    return {
        products,
        pagination: {
            total: totalProducts,
            page,
            limit,
            totalPages: Math.ceil(totalProducts / limit),
            hasNext: page < Math.ceil(totalProducts / limit),
            hasPrev: page > 1
        },
        filters: {
            applied: {
                search: searchTrim || '',
                category: filter.categories || '',
                subcategory: filter.subcategories || '',
                sortBy,
                sortOrder
            },
            totalResults: totalProducts
        }
    };
};

const getStandaloneProducts = async ({ filter = {}, page = 1, limit = 10, search = '', sortBy = 'createdAt', sortOrder = 'desc' }) => {
    // Build search query for standalone products - only search by name and description
    let searchQuery = {};
    const searchTrim = typeof search === 'string' ? search.trim() : '';
    if (searchTrim) {
        const safe = escapeRegex(searchTrim);
        searchQuery = {
            $or: [{ name: { $regex: safe, $options: 'i' } }, { description: { $regex: safe, $options: 'i' } }]
        };
    }

    // Build category and subcategory filters
    let categoryFilter = {};
    if (filter.categories) {
        categoryFilter.categories = filter.categories;
    }
    if (filter.subcategories) {
        categoryFilter.subcategories = filter.subcategories;
    }

    // Combine filters with organization filter and standalone filter
    const finalFilter = {
        ...filter,
        isStandalone: true, // Ensure standalone products only
        isDeleted: false,
        ...searchQuery,
        ...categoryFilter
    };

    // Ensure isStandalone is not overridden
    finalFilter.isStandalone = true;

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get total count for pagination
    const totalProducts = await Product.countDocuments(finalFilter);

    // Build sort criteria
    const sortCriteria = {};
    sortCriteria[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Build query with pagination and deep population
    const query = Product.find(finalFilter)
        .populate({
            path: 'categories',
            select: 'name description'
        })
        .populate({
            path: 'subcategories',
            select: 'name description',
            populate: {
                path: 'category',
                select: 'name'
            }
        })
        .populate({
            path: 'barcode',
            select: 'barcodeNumber'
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

    const products = await query.exec();

    return {
        products,
        pagination: {
            total: totalProducts,
            page,
            limit,
            totalPages: Math.ceil(totalProducts / limit),
            hasNext: page < Math.ceil(totalProducts / limit),
            hasPrev: page > 1
        },
        filters: {
            applied: {
                search: searchTrim || '',
                category: filter.categories || '',
                subcategory: filter.subcategories || '',
                sortBy,
                sortOrder
            },
            totalResults: totalProducts
        }
    };
};

const getProduct = async (id) => {
    return await Product.findOne({ _id: id, isDeleted: false })
        .populate('categories')
        .populate('subcategories')
        .populate('barcode')
        .populate({
            path: 'variants',
            populate: {
                path: 'barcode',
                model: 'BarcodeGenerator',
                select: 'barcodeNumber'
            }
        })
        .lean();
};

const updateProductByID = async (id, update) => {
    const product = await Product.findOneAndUpdate({ _id: id, isDeleted: false }, update, { new: true });
    if (!product) return null;

    const populatedProduct = await Product.findById(product._id)
        .populate('categories')
        .populate('subcategories')
        .populate('barcode')
        .populate({
            path: 'variants',
            populate: {
                path: 'barcode',
                model: 'BarcodeGenerator',
                select: 'barcodeNumber'
            }
        })
        .lean();
    return populatedProduct;
};

const deleteProductByID = async (id, deletedBy) => {
    return await Product.findOneAndUpdate(
        { _id: id, isDeleted: false },
        {
            isDeleted: true,
            deletedAt: new Date(),
            deletedBy: deletedBy
        },
        { new: true }
    );
};

const ProductServices = {
    createProduct,
    getAllProducts,
    getStandaloneProducts,
    updateProductByID,
    getProduct,
    deleteProductByID
};

module.exports = ProductServices;
