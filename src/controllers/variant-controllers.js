const VariantServices = require('../services/variant-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');
const Barcode = require('../models/barcode-model');
const Variant = require('../models/variant-model');
const Product = require('../models/product-model');
const S3FileController = require('./s3-file-controller');
const BranchInventory = require('../models/BranchInventory');

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

// Add a new product variant
const createProductVariant = wrapAsync(async (req, res) => {
    const { product, size, design, length, width, purchasePrice, salePrice, colour, material, media, barcodeOption, manualBarcode, unit } = res.locals.jsonReq;

    const generateBarcodeNumber = () => {
        return Math.floor(100000 + Math.random() * 900000).toString();
    };

    const barcodeNumber = barcodeOption === 'auto' ? generateBarcodeNumber() : manualBarcode;
    const existingBarcode = await Barcode.findOne({ barcodeNumber });
    if (existingBarcode) {
        throw new ErrorHandler(400, 'Barcode already exists, try again.');
    }
    const variant = await VariantServices.createProductVariant({
        product,
        size,
        design,
        length,
        width,
        purchasePrice,
        salePrice,
        colour,
        material,
        media,
        unit,
        addedBy: req?.user?._id,
        organization: req?.user?.organization?._id || req?.user?.organization
    });

    // Create a new barcode
    const barcode = await Barcode.create({
        variant: variant._id,
        barcodeNumber,
        addedBy: req?.user?._id,
        organization: req?.user?.organization?._id || req?.user?.organization
    });
    if (!barcode) {
        // delete the variant from the database
        await VariantServices.deleteProductVariantByID(variant._id);
        throw new ErrorHandler(500, 'Failed to generate barcode, variant not created');
    }
    const createdVariant = await VariantServices.getProductVariant(variant?._id);
    sendResponse(res, createdVariant, 'Product variant added successfully');
});

// Update a product variant
const updateProductVariant = wrapAsync(async (req, res) => {
    const { product, size, design, length, width, purchasePrice, salePrice, colour, material, media, unit } = res.locals.jsonReq;
    const { id } = req.params;

    // Get the existing variant to check old media files
    const existingVariant = await VariantServices.getProductVariant(id);
    if (!existingVariant) {
        throw new ErrorHandler(404, 'Product variant not found');
    }

    const variant = await VariantServices.updateProductVariantByID(id, {
        product,
        size,
        design,
        length,
        width,
        purchasePrice,
        salePrice,
        colour,
        material,
        media,
        unit
    });

    if (!variant) throw new ErrorHandler(404, 'Product variant not found');

    // Clean up old media files that are no longer needed
    if (existingVariant.media && Array.isArray(existingVariant.media)) {
        const newMediaUrls = media || [];
        await S3FileController.cleanupOldMediaFiles(existingVariant.media, newMediaUrls);
    }

    sendResponse(res, variant, 'Product variant updated successfully');
});

// Delete a product variant
const deleteProductVariant = wrapAsync(async (req, res) => {
    const { id } = req.params;

    // Get the variant to check media files before deletion
    const existingVariant = await VariantServices.getProductVariant(id);
    if (!existingVariant) {
        throw new ErrorHandler(404, 'Product variant not found');
    }

    const variant = await VariantServices.deleteProductVariantByID(id);

    if (!variant) throw new ErrorHandler(404, 'Product variant not found');

    // Clean up media files from S3
    if (existingVariant.media && Array.isArray(existingVariant.media) && existingVariant.media.length > 0) {
        await S3FileController.deleteMultipleFilesFromS3(existingVariant.media);
    }

    sendResponse(res, variant, 'Product variant deleted successfully');
});

// Get all product variants
const getAllProductVariants = wrapAsync(async (req, res) => {
    const { page = 1, limit = 10, search = '' } = res.locals.jsonReq;

    const variants = await VariantServices.getAllProductVariants({ 
        page: parseInt(page), 
        limit: parseInt(limit), 
        search 
    });

    sendResponse(res, variants);
});

const getProductVariantsByProductID = wrapAsync(async (req, res) => {
    const { id } = req.params;

    const variants = await VariantServices.getProductVariantsByProductID(id);

    if (!variants) throw new ErrorHandler(404, 'Product variants not found');

    sendResponse(res, variants);
});

// Get a single product variant
const getProductVariantViaBarcode = wrapAsync(async (req, res) => {
    const { barcode } = req.params;
    const barcodeDoc = await Barcode.findOne({ barcodeNumber: barcode });
    if (!barcodeDoc) throw new ErrorHandler(404, 'Barcode not found, make sure the barcode is correct');
    // Get variant with populated barcode
    const variant = await VariantServices.getProductVariant(barcodeDoc.variant);
    if (!variant) throw new ErrorHandler(404, 'Product variant not found');

    // Create response object
    const response = {
        ...variant
    };

    sendResponse(res, response);
});

const getAllBarcodes = wrapAsync(async (req, res) => {
    const user = req.user;
    const organizationFilter = createOrganizationFilter(user);
    const barcodes = await VariantServices.getAllBarcodes(organizationFilter);

    if (!barcodes) throw new ErrorHandler(404, 'Barcodes not found');

    sendResponse(res, barcodes);
});

const getPaginatedBarcodes = wrapAsync(async (req, res) => {
    const { page = 1, limit = 10, barcodeNumber } = req.query;
    const user = req.user;
    const organizationFilter = createOrganizationFilter(user);
    let query = { ...organizationFilter };
    
    if (barcodeNumber) {
        query['barcode.barcodeNumber'] = barcodeNumber; // Keep as string for partial matching
    }
    const barcodes = await VariantServices.getPaginatedBarcodes(page, limit, query);

    if (!barcodes) throw new ErrorHandler(404, 'Barcodes not found');

    sendResponse(res, barcodes);
});

// Comprehensive search for variants and standalone products
const searchVariants = wrapAsync(async (req, res) => {
    const { search = '', page = 1, limit = 20 } = res.locals.jsonReq;
    const user = req.user;
    
    const organizationFilter = createOrganizationFilter(user);
    
    // Build search query for variants
    let variantSearchQuery = { ...organizationFilter };
    let standaloneSearchQuery = { ...organizationFilter };
    
    if (search) {
        const searchRegex = { $regex: search, $options: 'i' };
        
        // Search in variants
        variantSearchQuery = {
            ...organizationFilter,
            $or: [
                // Search in variant attributes
                { size: searchRegex },
                { design: searchRegex },
                { colour: searchRegex },
                { material: searchRegex },
                // Only search length if it's a number
                ...(isNaN(search) ? [] : [{ length: parseFloat(search) }]),
                { unit: searchRegex },
                // Search in barcode number
                { 'barcode.barcodeNumber': { $regex: search.replace(/\D/g, ''), $options: 'i' } },
                // Search in product name
                { 'product.name': searchRegex },
                { 'product.description': searchRegex },
                // Search in categories
                { 'product.categories.name': searchRegex },
                // Search in subcategories
                { 'product.subcategories.name': searchRegex },
                // Search in prices
                { salePrice: isNaN(search) ? { $exists: true } : parseFloat(search) },
                { purchasePrice: isNaN(search) ? { $exists: true } : parseFloat(search) }
            ]
        };
        
        // Search in standalone products
        standaloneSearchQuery = {
            ...organizationFilter,
            isStandalone: true,
            $or: [
                // Search in product name
                { name: searchRegex },
                { description: searchRegex },
                // Search in barcode number
                { 'barcode.barcodeNumber': { $regex: search.replace(/\D/g, ''), $options: 'i' } },
                // Search in categories
                { 'categories.name': searchRegex },
                // Search in subcategories
                { 'subcategories.name': searchRegex },
                // Search in standalone product attributes
                { size: searchRegex },
                { design: searchRegex },
                { colour: searchRegex },
                { material: searchRegex },
                // Only search length if it's a number
                ...(isNaN(search) ? [] : [{ length: parseFloat(search) }]),
                { unit: searchRegex },
                // Search in prices
                { salePrice: isNaN(search) ? { $exists: true } : parseFloat(search) },
                { purchasePrice: isNaN(search) ? { $exists: true } : parseFloat(search) }
            ]
        };
    }
    
    // Calculate pagination
    const skip = (page - 1) * limit;
    
    try {
        // Get variants with populated data
        const variants = await Variant.find(variantSearchQuery)
            .populate({
                path: 'product',
                populate: [
                    { path: 'categories' },
                    { path: 'subcategories' }
                ]
            })
            .populate('barcode')
            .skip(skip)
            .limit(limit)
            .sort({ createdAt: -1 })
            .lean();
        
        // Get standalone products
        const standaloneProducts = await Product.find(standaloneSearchQuery)
            .populate('categories')
            .populate('subcategories')
            .populate('barcode')
            .skip(skip)
            .limit(limit)
            .sort({ createdAt: -1 })
            .lean();
        
        // Filter out products that have variants (to avoid duplicates)
        const productIdsWithVariants = variants.map(v => v.product._id.toString());
        const filteredStandaloneProducts = standaloneProducts.filter(product => 
            !productIdsWithVariants.includes(product._id.toString())
        );
        
        // Get inventory data for all barcodes
        const allBarcodes = [
            ...variants.map(v => v.barcode?._id).filter(Boolean),
            ...filteredStandaloneProducts.map(p => p.barcode?._id).filter(Boolean)
        ];

        const inventoryData = await BranchInventory.find({
            barcode: { $in: allBarcodes }
        }).lean();

        // Create inventory map and filter out zero quantity items
        const inventoryMap = {};
        inventoryData.forEach(inv => {
            const totalQty = inv.batches.reduce((sum, batch) => sum + (batch.quantity || 0), 0);
            if (totalQty > 0) {
                inventoryMap[inv.barcode.toString()] = totalQty;
            }
        });

        // Filter variants to only include those with inventory
        const variantsWithInventory = variants.filter(variant => 
            inventoryMap[variant.barcode?._id] > 0
        );

        // Filter standalone products to only include those with inventory
        const standaloneProductsWithInventory = filteredStandaloneProducts.filter(product => 
            product.barcode && inventoryMap[product.barcode._id] > 0
        );
        
        // Transform variants to consistent format with inventory data
        const variantResults = variantsWithInventory.map(variant => ({
            _id: variant._id,
            type: 'variant',
            product: variant.product,
            barcode: variant.barcode,
            size: variant.size,
            design: variant.design,
            colour: variant.colour,
            material: variant.material,
            length: variant.length,
            unit: variant.unit,
            purchasePrice: variant.purchasePrice,
            salePrice: variant.salePrice,
            media: variant.media,
            availableQty: inventoryMap[variant.barcode?._id],
            createdAt: variant.createdAt,
            updatedAt: variant.updatedAt
        }));
        
        // Transform standalone products to consistent format with inventory data
        const standaloneResults = standaloneProductsWithInventory.map(product => ({
            _id: product._id,
            type: 'standalone',
            product: {
                _id: product._id,
                name: product.name,
                description: product.description,
                categories: product.categories,
                subcategories: product.subcategories,
                isStandalone: true,
                unit: product.unit,
                media: product.media,
                addedBy: product.addedBy,
                organization: product.organization,
                createdAt: product.createdAt,
                updatedAt: product.updatedAt
            },
            barcode: product.barcode,
            size: product.size,
            design: product.design,
            colour: product.colour,
            material: product.material,
            length: product.length,
            unit: product.unit,
            purchasePrice: product.purchasePrice,
            salePrice: product.salePrice,
            media: product.media,
            availableQty: inventoryMap[product.barcode?._id],
            createdAt: product.createdAt,
            updatedAt: product.updatedAt
        }));
        
        // Combine and sort results
        const combinedResults = [...variantResults, ...standaloneResults];
        
        // Get total counts for pagination (only items with inventory)
        const totalResults = variantResults.length + standaloneResults.length;
        
        sendResponse(res, {
            results: combinedResults,
            pagination: {
                total: totalResults,
                page: parseInt(page),
                limit: parseInt(limit),
                totalPages: Math.ceil(totalResults / limit),
                hasNext: page < Math.ceil(totalResults / limit),
                hasPrev: page > 1
            }
        });
        
    } catch (error) {
        throw new ErrorHandler(500, `Search failed: ${error.message}`);
    }
});

// Search by barcode specifically
const searchByBarcode = wrapAsync(async (req, res) => {
    const { barcode } = res.locals.jsonReq;
    console.log("Barcode: ", barcode);
    const user = req.user;
    
    if (!barcode) {
        throw new ErrorHandler(400, 'Barcode is required');
    }
    
    const organizationFilter = createOrganizationFilter(user);
    
    try {
        // First try to find by barcode number
        const barcodeDoc = await Barcode.findOne({ 
            barcodeNumber: barcode,
            ...organizationFilter
        }).populate('organization');
        
        if (!barcodeDoc) {
            throw new ErrorHandler(404, 'Barcode not found');
        }
        
        validateOrganizationOwnership(user, barcodeDoc);
        
        let result = null;
        
        if (barcodeDoc.variant) {
            // Get variant with populated data
            const variant = await Variant.findById(barcodeDoc.variant)
                .populate({
                    path: 'product',
                    populate: [
                        { path: 'categories' },
                        { path: 'subcategories' }
                    ]
                })
                .populate('barcode')
                .lean();
                
            if (variant) {
                // Get inventory data for this barcode
                const inventoryData = await BranchInventory.findOne({
                    barcode: barcodeDoc._id
                }).lean();
                
                const availableQty = inventoryData?.batches?.reduce((sum, batch) => 
                    sum + (batch.quantity || 0), 0) || 0;
                
                result = {
                    _id: variant._id,
                    type: 'variant',
                    product: variant.product,
                    barcode: variant.barcode,
                    size: variant.size,
                    design: variant.design,
                    colour: variant.colour,
                    material: variant.material,
                    length: variant.length,
                    unit: variant.unit,
                    purchasePrice: variant.purchasePrice,
                    salePrice: variant.salePrice,
                    media: variant.media,
                    availableQty,
                    createdAt: variant.createdAt,
                    updatedAt: variant.updatedAt
                };
            }
        } else if (barcodeDoc.product) {
            // Get standalone product
            const product = await Product.findById(barcodeDoc.product)
                .populate('categories')
                .populate('subcategories')
                .populate('barcode')
                .lean();
                
            if (product) {
                // Get inventory data for this barcode
                const inventoryData = await BranchInventory.findOne({
                    barcode: barcodeDoc._id
                }).lean();
                
                const availableQty = inventoryData?.batches?.reduce((sum, batch) => 
                    sum + (batch.quantity || 0), 0) || 0;
                
                result = {
                    _id: product._id,
                    type: 'standalone',
                    product: {
                        _id: product._id,
                        name: product.name,
                        description: product.description,
                        categories: product.categories,
                        subcategories: product.subcategories,
                        isStandalone: true,
                        unit: product.unit,
                        media: product.media,
                        addedBy: product.addedBy,
                        organization: product.organization,
                        createdAt: product.createdAt,
                        updatedAt: product.updatedAt
                    },
                    barcode: product.barcode,
                    size: product.size,
                    design: product.design,
                    colour: product.colour,
                    material: product.material,
                    length: product.length,
                    unit: product.unit,
                    purchasePrice: product.purchasePrice,
                    salePrice: product.salePrice,
                    media: product.media,
                    availableQty,
                    createdAt: product.createdAt,
                    updatedAt: product.updatedAt
                };
            }
        }
        
        if (!result) {
            throw new ErrorHandler(404, 'Product not found for this barcode');
        }
        
        sendResponse(res, result);
        
    } catch (error) {
        if (error instanceof ErrorHandler) {
            throw error;
        }
        throw new ErrorHandler(500, `Barcode search failed: ${error.message}`);
    }
});

module.exports = {
    createProductVariant,
    updateProductVariant,
    deleteProductVariant,
    getAllProductVariants,
    getProductVariantViaBarcode,
    getProductVariantsByProductID,
    getAllBarcodes,
    getPaginatedBarcodes,
    searchVariants,
    searchByBarcode
};
