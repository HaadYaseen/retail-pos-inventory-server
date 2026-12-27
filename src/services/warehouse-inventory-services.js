const WarehouseInventory = require('../models/warehouse-inventory-model');
const Variant = require('../models/variant-model');
const Product = require('../models/product-model');
const Stock = require('../models/stock-model');
const { calculatePaymentStatus } = require('../utils/common');

const populateOptions = [
    'warehouse',
    'barcode',
    {
        path: 'stock',
        populate: [
            {
                path: 'supplier',
                select: 'name email phone'
            },
            {
                path: 'purchase',
            }
        ]
    }
];

const newPopulateOptions = [
    'warehouse',
    {
        path: 'barcode',
        populate: {
            path: 'variant',
            populate: {
                path: 'product',
                select: 'name'
            }
        }
    },
    {
        path: 'stock',
        populate: [
            {
                path: 'supplier',
                select: 'name email phone'
            },
            {
                path: 'purchase',
            }
        ]
    }
];


const createWarehouseInventory = async (inventoryData, session) => {
    const inventory = new WarehouseInventory(inventoryData);
    await inventory.save({ session });
    return inventory;
};

const getExistingInventory = async (warehouseId, barcodeId, organizationId, session) => {
    // Don't use session for checking existing inventory - we want to see all committed data
    return await WarehouseInventory.findOne({
        warehouse: warehouseId,
        barcode: barcodeId,
        organization: organizationId
    });
};

// services/warehouseInventoryService.js
const createBulkWarehouseInventory = async (items, user, session) => {
    const results = [];
    const errors = [];

    await Promise.all(
        items.map(async (item, index) => {
            try {
                const {
                    warehouse,
                    barcode,
                    quantity,
                    supplier,
                    price,
                    pricePaidAtMoment,
                    remainingPrice,
                    purchaseDate,
                    dueDate,
                    notes,
                    organization
                } = item;

                // Create stock with payment history
                const paymentHistory = [{
                    date: purchaseDate,
                    paidAmount: pricePaidAtMoment,
                    remainingAmount: remainingPrice,
                    isLatest: true // TODO: check if this is correct
                }];

                const paymentStatus = calculatePaymentStatus(pricePaidAtMoment, remainingPrice, price);

                const stock = await Stock.create({
                    barcode,
                    supplier,
                    quantity,
                    price,
                    pricePerUnit: price / quantity,
                    purchaseDate,
                    dueDate,
                    notes,
                    locationType: 'warehouse',
                    location: warehouse,
                    addedBy: user._id,
                    organization
                });

                // Update or create warehouse inventory
                // Don't use session for checking existing inventory - we want to see all committed data
                const existingInventory = await WarehouseInventory.findOne({
                    warehouse,
                    barcode,
                    organization
                });

                if (existingInventory) {
                    // Add stock to existing inventory
                    existingInventory.stock.push(stock._id);
                    await existingInventory.save({ session });
                    
                    const updatedInventory = await WarehouseInventory.findById(existingInventory._id)
                        .populate('stock')
                        .session(session);

                    results.push({
                        index,
                        success: true,
                        message: "Stock added to existing inventory",
                        data: updatedInventory,
                    });
                } else {
                    // Create new inventory with stock
                    const newInventory = await WarehouseInventory.create({
                        warehouse,
                        barcode,
                        stock: [stock._id],
                        addedBy: user._id,
                        organization,
                        date: purchaseDate
                    });

                    const populatedInventory = await WarehouseInventory.findById(newInventory._id)
                        .populate('stock')
                        .session(session);

                    results.push({
                        index,
                        success: true,
                        message: "New inventory created",
                        data: populatedInventory,
                    });
                }
            } catch (error) {
                errors.push({
                    index,
                    success: false,
                    message: error.message,
                    data: item,
                });
            }
        })
    );

    return { results, errors };
};

//older
// const createBulkWarehouseInventory = async (items, user) => {
//     const results = [];
//     const errors = [];
    
//     for (let i = 0; i < items.length; i++) {
//         const item = items[i];
//         try {
//             const { warehouse, barcode, quantity, supplier, purchasePrice, date } = item;
            
//             // Check if inventory already exists
//             const existingInventory = await WarehouseInventory.findOne({ 
//                 warehouse, 
//                 barcode,
//                 organization: user?.organization?._id || user?.organization 
//             });
            
//             if (existingInventory) {
//                 // Add new stock to existing inventory
//                 const newBatch = {
//                     quantity: quantity || 0,
//                     supplier: supplier,
//                     purchasePrice: purchasePrice || 0,
//                     sourceTransfer: null,
//                     addedAt: new Date(),
//                     date: date || new Date()
//                 };
                
//                 const updatedInventory = await WarehouseInventory.findByIdAndUpdate(
//                     existingInventory._id,
//                     { $push: { stocks: newBatch } },
//                     { new: true, runValidators: true }
//                 ).populate(populateOptions);
                
//                 // Manually populate barcode data
//                 if (updatedInventory.barcode) {
//                     if (updatedInventory.barcode.variant) {
//                         const variant = await Variant.findById(updatedInventory.barcode.variant)
//                             .populate({
//                                 path: 'product',
//                                 populate: ['categories', 'subcategories']
//                             })
//                             .lean();
                        
//                         if (variant) {
//                             updatedInventory.barcode.variant = variant;
//                         }
//                     } else if (updatedInventory.barcode.product) {
//                         const product = await Product.findById(updatedInventory.barcode.product)
//                             .populate(['categories', 'subcategories'])
//                             .lean();
                        
//                         if (product) {
//                             updatedInventory.barcode.product = product;
//                         }
//                     }
//                 }
                
//                 results.push({
//                     index: i,
//                     success: true,
//                     message: 'Stock added to existing inventory',
//                     data: updatedInventory
//                 });
//             } else {
//                 // Create new inventory
//                 const newInventory = await WarehouseInventory.create({
//                     warehouse,
//                     barcode,
//                     stocks: [{
//                         quantity: quantity || 0,
//                         supplier: supplier,
//                         purchasePrice: purchasePrice || 0,
//                         sourceTransfer: null,
//                         addedAt: new Date(),
//                         date: date || new Date()
//                     }],
//                     addedBy: user._id,
//                     organization: user?.organization?._id || user?.organization,
//                     date: date || new Date()
//                 });
                
//                 const populatedInventory = await WarehouseInventory.findById(newInventory._id).populate(populateOptions);
                
//                 // Manually populate barcode data
//                 if (populatedInventory.barcode) {
//                     if (populatedInventory.barcode.variant) {
//                         const variant = await Variant.findById(populatedInventory.barcode.variant)
//                             .populate({
//                                 path: 'product',
//                                 populate: ['categories', 'subcategories']
//                             })
//                             .lean();
                        
//                         if (variant) {
//                             populatedInventory.barcode.variant = variant;
//                         }
//                     } else if (populatedInventory.barcode.product) {
//                         const product = await Product.findById(populatedInventory.barcode.product)
//                             .populate(['categories', 'subcategories'])
//                             .lean();
                        
//                         if (product) {
//                             populatedInventory.barcode.product = product;
//                         }
//                     }
//                 }
                
//                 results.push({
//                     index: i,
//                     success: true,
//                     message: 'New inventory created',
//                     data: populatedInventory
//                 });
//             }
//         } catch (error) {
//             errors.push({
//                 index: i,
//                 success: false,
//                 message: error.message,
//                 data: item
//             });
//         }
//     }
    
//     return { results, errors };
// };

const getAllWarehouseInventories = async (filter = {}) => {
    const inventories = await WarehouseInventory.find(filter).populate(populateOptions).sort({ createdAt: -1 }).lean();
    
    // Manually populate barcode data for each inventory
    for (let inventory of inventories) {
        if (inventory.barcode) {
            if (inventory.barcode.variant) {
                // Populate variant and its product
                const variant = await Variant.findById(inventory.barcode.variant)
                    .populate({
                        path: 'product',
                        populate: ['categories', 'subcategories']
                    })
                    .lean();
                
                if (variant) {
                    inventory.barcode.variant = variant;
                }
            } else if (inventory.barcode.product) {
                // Populate standalone product
                const product = await Product.findById(inventory.barcode.product)
                    .populate(['categories', 'subcategories'])
                    .lean();
                
                if (product) {
                    inventory.barcode.product = product;
                }
            }
        }
    }
    
    return inventories;
};

const getWarehouseInventoryById = async (id) => {
    const inventory = await WarehouseInventory.findById(id).populate(populateOptions).lean();
    
    if (inventory && inventory.barcode) {
        if (inventory.barcode.variant) {
            // Populate variant and its product
            const variant = await Variant.findById(inventory.barcode.variant)
                .populate({
                    path: 'product',
                    populate: ['categories', 'subcategories']
                })
                .lean();
            
            if (variant) {
                inventory.barcode.variant = variant;
            }
        } else if (inventory.barcode.product) {
            // Populate standalone product
            const product = await Product.findById(inventory.barcode.product)
                .populate(['categories', 'subcategories'])
                .lean();
            
            if (product) {
                inventory.barcode.product = product;
            }
        }
    }
    
    return inventory;
};

const increaseWarehouseInventoryById = async (id, update) => {
    return await WarehouseInventory.findByIdAndUpdate(id, update, {
        new: true,
        runValidators: true // This ensures the pre-save hook runs
    }).lean();
};

const replaceWarehouseInventoryBatchesById = async (id, update) => {
    return await WarehouseInventory.findByIdAndUpdate(
        id,
        { $set: update },
        {
            new: true,
            runValidators: true
        }
    ).lean();
};

const deleteWarehouseInventoryById = async (id) => {
    const inventory = await WarehouseInventory.findById(id);
    if (!inventory) {
        throw new Error('Warehouse inventory not found');
    }
    await WarehouseInventory.findByIdAndDelete(id);
};

const getInventoriesByWarehouseId = async (warehouseId) => {
    const inventories = await WarehouseInventory.find({ warehouse: warehouseId }).populate(newPopulateOptions).sort({ createdAt: -1 }).lean();
    
    // Manually populate barcode data for each inventory
    for (let inventory of inventories) {
        if (inventory.barcode) {
            if (inventory.barcode.variant) {
                // Populate variant and its product
                const variant = await Variant.findById(inventory.barcode.variant)
                    .populate({
                        path: 'product',
                        populate: ['categories', 'subcategories']
                    })
                    .lean();
                
                if (variant) {
                    inventory.barcode.variant = variant;
                }
            } else if (inventory.barcode.product) {
                // Populate standalone product
                const product = await Product.findById(inventory.barcode.product)
                    .populate(['categories', 'subcategories'])
                    .lean();
                
                if (product) {
                    inventory.barcode.product = product;
                }
            }
        }
    }
    
    return inventories;
};

const getInventoriesByBarcode = async (barcodeId) => {
    const inventories = await WarehouseInventory.find({ barcode: barcodeId }).populate(populateOptions).sort({ createdAt: -1 }).lean();
    
    // Manually populate barcode data for each inventory
    for (let inventory of inventories) {
        if (inventory.barcode) {
            if (inventory.barcode.variant) {
                // Populate variant and its product
                const variant = await Variant.findById(inventory.barcode.variant)
                    .populate({
                        path: 'product',
                        populate: ['categories', 'subcategories']
                    })
                    .lean();
                
                if (variant) {
                    inventory.barcode.variant = variant;
                }
            } else if (inventory.barcode.product) {
                // Populate standalone product
                const product = await Product.findById(inventory.barcode.product)
                    .populate(['categories', 'subcategories'])
                    .lean();
                
                if (product) {
                    inventory.barcode.product = product;
                }
            }
        }
    }
    
    return inventories;
};

// Get paginated warehouse inventories with minimal population for performance
const getPaginatedWarehouseInventories = async (warehouseId, options = {}) => {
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
        warehouse: warehouseId,
        isDeleted: false 
    };

    // Add search filter if provided
    if (search && search.trim()) {
        const searchTerm = search.trim();
        const numericSearchTerm = parseInt(searchTerm, 10);
        
        if (!isNaN(numericSearchTerm)) {
            // If search term is numeric, find barcode by number first
            const Barcode = require('../models/barcode-model');
            const barcodeDoc = await Barcode.findOne({ 
                barcodeNumber: numericSearchTerm,
                isDeleted: false 
            });
            
            if (barcodeDoc) {
                // Search for warehouse inventories with this barcode
                filter.barcode = barcodeDoc._id;
            } else {
                // If barcode doesn't exist, return empty results
                filter._id = { $exists: false }; // This will return no results
            }
        }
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
                    select: 'size colour length width unit material',
                    populate: {
                        path: 'product',
                        select: 'name'
                    }
                },
                {
                    path: 'product',
                    select: 'name size colour length unit material'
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
    const total = await WarehouseInventory.countDocuments(filter);

    // Get paginated data
    const inventories = await WarehouseInventory.find(filter)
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

const WarehouseInventoryServices = {
    createWarehouseInventory,
    createBulkWarehouseInventory,
    getAllWarehouseInventories,
    getWarehouseInventoryById,
    increaseWarehouseInventoryById,
    replaceWarehouseInventoryBatchesById,
    deleteWarehouseInventoryById,
    getInventoriesByWarehouseId,
    getInventoriesByBarcode,
    getExistingInventory,
    getPaginatedWarehouseInventories
};

module.exports = WarehouseInventoryServices;
