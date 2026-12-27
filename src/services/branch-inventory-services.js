const BranchInventory = require('../models/BranchInventory');
const Variant = require('../models/variant-model');
const Product = require('../models/product-model');

const populateOptions = [
    'branch',
    {
        path: 'stock',
        populate: {
            path: 'supplier',
            select: 'name email phone'
        }
    },
    {
        path: 'barcode',
        populate: [
            {
                path: 'variant',
                populate: {
                    path: 'product',
                    populate: ['categories', 'subcategories']
                }
            },
            {
                path: 'product',
                populate: ['categories', 'subcategories']
            }
        ]
    }
];


const createBranchInventory = async (data, session = null) => {
    if (session) {
        return await BranchInventory.create([data], { session });
    }
    return await BranchInventory.create(data);
};

const createBulkBranchInventory = async (items, user) => {
    const results = [];
    const errors = [];

    for (const item of items) {
        try {
            const exists = await BranchInventory.findOne({
                branch: item.branch,
                barcode: item.barcode,
                organization: user.organization._id
            });

            if (exists) {
                errors.push({ barcode: item.barcode, message: 'Entry already exists' });
                continue;
            }

            const inventory = await BranchInventory.create({
                branch: item.branch,
                barcode: item.barcode,
                stock: [], // Will be populated by the controller
                addedBy: user._id,
                organization: user.organization._id,
                date: new Date()
            });

            results.push(inventory);
        } catch (err) {
            errors.push({ barcode: item.barcode, message: err.message });
        }
    }

    return { results, errors };
};


const increaseBranchInventoryById = async (id, updateObj) => {
    return await BranchInventory.findByIdAndUpdate(id, updateObj, { new: true });
};

const replaceBranchInventoryStockById = async (id, updateObj) => {
    return await BranchInventory.findByIdAndUpdate(id, updateObj, { new: true });
};

const getAllBranchInventories = async (filter = {}) => {
    console.log("filter: ", filter);

    const inventories = await BranchInventory.find(filter).populate(populateOptions).sort({ createdAt: -1 }).lean();
    
    // Manually populate barcode data for both variant and standalone products
    for (const inventory of inventories) {
        if (inventory.barcode) {
            if (inventory.barcode.variant) {
                // Populate variant.product.categories and variant.product.subcategories
                const populatedVariant = await Variant.findById(inventory.barcode.variant._id)
                    .populate({
                        path: 'product',
                        populate: ['categories', 'subcategories']
                    })
                    .lean();
                inventory.barcode.variant = populatedVariant;
            } else if (inventory.barcode.product) {
                // Populate product.categories and product.subcategories
                const populatedProduct = await Product.findById(inventory.barcode.product._id)
                    .populate(['categories', 'subcategories'])
                    .lean();
                inventory.barcode.product = populatedProduct;
            }
        }
    }
    
    return inventories;
};


const getExistingInventoryForBranch = async (branchId, barcodeId, organizationId, session) => {
    // Don't use session for checking existing inventory - we want to see all committed data
    return await BranchInventory.findOne({
        branch: branchId,
        barcode: barcodeId,
        organization: organizationId
    });
};

const getBranchInventoryById = async (id) => {
    const inventory = await BranchInventory.findById(id).populate(populateOptions).lean();
    console.log('inventory:', inventory);
    return inventory;
};

// const updateBranchInventoryById = async (id, update) => {
//     return await BranchInventory.findByIdAndUpdate(id, update, {
//         new: true
//     }).lean();
// };

const deleteBranchInventoryById = async (id) => {
    const inventory = await BranchInventory.findById(id);
    if (!inventory) {
        throw new Error('Branch inventory not found');
    }
    await BranchInventory.findByIdAndDelete(id);
};

const getInventoriesByBranchId = async (branchId) => {
    const inventories = await BranchInventory.find({ branch: branchId }).populate(populateOptions).sort({ createdAt: -1 }).lean();
    
    // Manually populate barcode data for both variant and standalone products
    for (const inventory of inventories) {
        if (inventory.barcode) {
            if (inventory.barcode.variant) {
                // Populate variant.product.categories and variant.product.subcategories
                const populatedVariant = await Variant.findById(inventory.barcode.variant._id)
                    .populate({
                        path: 'product',
                        populate: ['categories', 'subcategories']
                    })
                    .lean();
                inventory.barcode.variant = populatedVariant;
            } else if (inventory.barcode.product) {
                // Populate product.categories and product.subcategories
                const populatedProduct = await Product.findById(inventory.barcode.product._id)
                    .populate(['categories', 'subcategories'])
                    .lean();
                inventory.barcode.product = populatedProduct;
            }
        }
    }
    
    return inventories;
};

// const getInventoriesByProductId = async (productId) => {
//     return await BranchInventory.find({ product: productId })
//         .populate('branch')
//         .populate('mainCategory')
//         .populate('subCategory')
//         .populate('product')
//         .populate('productVariant')
//         .sort({ createdAt: -1 })
//         .lean();
// };

const getInventoriesByBarcode = async (barcodeId) => {
    return await BranchInventory.find({ barcode: barcodeId }).populate(populateOptions).sort({ createdAt: -1 }).lean();
};

// Get paginated branch inventories with minimal population for performance
const getPaginatedBranchInventories = async (branchId, options = {}) => {
    const { 
        page = 1, 
        limit = 10, 
        search = '', 
        sortBy = 'createdAt', 
        sortOrder = 'desc' 
    } = options;

    const parsedLimit = parseInt(limit, 10);
    const parsedPage = parseInt(page, 10);
    const skip = (parsedPage - 1) * parsedLimit;

    // Build filter
    const filter = { 
        branch: branchId,
        isDeleted: false 
    };

    // Add search filter if provided
    if (search && search.trim()) {
        filter.$or = [
            { 'barcode.barcodeNumber': { $regex: search.trim(), $options: 'i' } }
        ];
    }

    // Build sort criteria
    const sort = {};
    if (sortBy) {
        const order = sortOrder === 'desc' ? -1 : 1;
        sort[sortBy] = order;
    } else {
        sort.createdAt = -1;
    }

    // Minimal population for performance
    const minimalPopulateOptions = [
        {
            path: 'barcode',
            select: 'barcodeNumber',
            populate: [
                {
                    path: 'variant',
                    select: 'size colour length width unit',
                    populate: {
                        path: 'product',
                        select: 'name'
                    }
                },
                {
                    path: 'product',
                    select: 'name size colour length unit'
                }
            ]
        },
        {
            path: 'stock',
            select: 'quantity price',
            populate: {
                path: 'supplier',
                select: 'name'
            }
        }
    ];

    // Get total count
    const total = await BranchInventory.countDocuments(filter);

    // Get paginated data
    const inventories = await BranchInventory.find(filter)
        .populate(minimalPopulateOptions)
        .sort(sort)
        .skip(skip)
        .limit(parsedLimit)
        .lean();

    // Calculate total quantity for each inventory
    const inventoriesWithQuantity = inventories.map(inventory => {
        const totalQuantity = inventory.stock?.reduce((acc, stock) => acc + (stock.quantity || 0), 0) || 0;
        return {
            ...inventory,
            totalQuantity
        };
    });

    return {
        inventories: inventoriesWithQuantity,
        pagination: {
            totalItems: total,
            currentPage: parsedPage,
            itemsPerPage: parsedLimit,
            totalPages: Math.ceil(total / parsedLimit),
            hasNextPage: parsedPage < Math.ceil(total / parsedLimit),
            hasPreviousPage: parsedPage > 1
        },
        filters: {
            applied: filter,
            totalResults: total
        }
    };
};

const BranchInventoryServices = {
    getBranchInventoryById,
    getAllBranchInventories,
    getInventoriesByBarcode,
    getInventoriesByBranchId,
    deleteBranchInventoryById,
    createBranchInventory,
    createBulkBranchInventory,
    increaseBranchInventoryById,
    replaceBranchInventoryStockById,
    getExistingInventoryForBranch,
    getPaginatedBranchInventories
};

module.exports = BranchInventoryServices;
