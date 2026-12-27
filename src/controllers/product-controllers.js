/* eslint-disable indent */
const ProductServices = require('../services/product-services');
const VariantServices = require('../services/variant-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');
const Barcode = require('../models/barcode-model');
const ProductModel = require('../models/product-model');
const S3FileController = require('./s3-file-controller');
const Variant = require('../models/variant-model');

// Helper function to send response
const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

const createProduct = wrapAsync(async (req, res) => {
    const { 
        name, 
        description, 
        categories, 
        subcategories, 
        isStandalone,
        // Standalone product fields
        size,
        design,
        length,
        purchasePrice,
        salePrice,
        colour,
        material,
        media,
        unit,
        barcodeOption,
        manualBarcode,
    } = res.locals.jsonReq;
    const user = req.user;

    // Validate standalone product requirements
    if (isStandalone) {
        if (!purchasePrice || !salePrice) {
            throw new ErrorHandler(400, 'Purchase price and sale price are required for standalone products');
        }
    } else {
        // For non-standalone products, categories and subcategories are required
        if (!categories?.length || !subcategories?.length) {
            throw new ErrorHandler(400, 'At least one category and subcategory is required for products with variants');
        }
    }

    const productData = {
        name,
        description,
        categories,
        subcategories,
        isStandalone,
        addedBy: user._id,
        organization: user?.organization?._id || user?.organization
    };

    // Add standalone product fields if it's a standalone product
    if (isStandalone) {
        Object.assign(productData, {
            size,
            design,
            length,
            purchasePrice,
            salePrice,
            colour,
            material,
            media,
            unit: unit || 'cm'
        });
    }

    const product = await ProductServices.createProduct(productData);

    // Create barcode for standalone products
    if (isStandalone) {
        const generateBarcodeNumber = () => {
            return Math.floor(100000 + Math.random() * 900000).toString();
        };

        const barcodeNumber = barcodeOption === 'auto' ? generateBarcodeNumber() : manualBarcode;
        const existingBarcode = await Barcode.findOne({ barcodeNumber });
        if (existingBarcode) {
            throw new ErrorHandler(400, 'Barcode already exists, try again.');
        }

        const barcode = await Barcode.create({
            product: product._id,
            barcodeNumber,
            addedBy: user._id,
            organization: user?.organization?._id || user?.organization
        });

        if (!barcode) {
            await ProductServices.deleteProductByID(product._id);
            throw new ErrorHandler(500, 'Failed to generate barcode, product not created');
        }
    }

    sendResponse(res, product, 'Product added successfully');
});

const updateProduct = wrapAsync(async (req, res) => {
    const { 
        name, 
        description, 
        categories, 
        subcategories,
        isStandalone,
        // Standalone product fields
        size,
        design,
        length,
        purchasePrice,
        salePrice,
        colour,
        material,
        media,
        unit,
        stockSetting
    } = res.locals.jsonReq;
    const { id } = req.params;
    const user = req.user;

    // First check if product exists and belongs to user's organization
    const existingProduct = await ProductServices.getProduct({ _id: id });
    if (!existingProduct) throw new ErrorHandler(404, 'Product not found');
    
    validateOrganizationOwnership(user, existingProduct);

    const wasStandalone = Boolean(existingProduct.isStandalone);
    const willBeStandalone = Boolean(isStandalone);

    if (!wasStandalone && willBeStandalone) {
        const variantCount = await Variant.countDocuments({ product: id, isDeleted: false });
        if (variantCount > 0) {
            throw new ErrorHandler(
                400,
                'Remove all variants for this product before converting it to a standalone product.'
            );
        }
    }

    if (wasStandalone && !willBeStandalone) {
        if (!categories?.length || !subcategories?.length) {
            throw new ErrorHandler(400, 'At least one category and subcategory is required when switching to variants');
        }
        await Barcode.findOneAndDelete({ product: id });
    }

    const setDoc = {
        name,
        description,
        stockSetting,
        isStandalone: willBeStandalone
    };

    if (willBeStandalone) {
        Object.assign(setDoc, {
            size,
            design,
            length,
            purchasePrice,
            salePrice,
            colour,
            material,
            media,
            unit: unit || 'cm'
        });
        if (Array.isArray(categories)) setDoc.categories = categories;
        if (Array.isArray(subcategories)) setDoc.subcategories = subcategories;
    } else {
        Object.assign(setDoc, {
            categories,
            subcategories
        });
    }

    const unsetDoc = {};
    if (!willBeStandalone) {
        Object.assign(unsetDoc, {
            size: 1,
            design: 1,
            length: 1,
            purchasePrice: 1,
            salePrice: 1,
            colour: 1,
            material: 1,
            media: 1,
            unit: 1
        });
    }

    if (!wasStandalone && willBeStandalone) {
        const existingBar = await Barcode.findOne({ product: id });
        if (!existingBar) {
            const generateBarcodeNumber = () => Math.floor(100000 + Math.random() * 900000).toString();
            let barcodeNumber = generateBarcodeNumber();
            let dup = await Barcode.findOne({ barcodeNumber });
            let attempts = 0;
            while (dup && attempts < 8) {
                barcodeNumber = generateBarcodeNumber();
                dup = await Barcode.findOne({ barcodeNumber });
                attempts += 1;
            }
            if (dup) {
                throw new ErrorHandler(400, 'Could not allocate a unique barcode; please try again.');
            }
            await Barcode.create({
                product: id,
                barcodeNumber,
                addedBy: user._id,
                organization: user?.organization?._id || user?.organization
            });
        }
    }

    const mongoUpdate = Object.keys(unsetDoc).length
        ? { $set: setDoc, $unset: unsetDoc }
        : { $set: setDoc };

    const updated = await ProductModel.findOneAndUpdate({ _id: id, isDeleted: false }, mongoUpdate, { new: true });
    if (!updated) throw new ErrorHandler(404, 'Product not found');

    const product = await ProductServices.getProduct({ _id: id });
    sendResponse(res, product, 'Product updated successfully');
});

const deleteProduct = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    
    const product = await ProductServices.getProduct({ _id: id });
    if (!product) throw new ErrorHandler(404, 'Product not found');
    
    validateOrganizationOwnership(user, product);
    
    const deletedProduct = await ProductServices.deleteProductByID(id, user._id);
    
    // Delete variants if it's not a standalone product
    if (!product.isStandalone) {
        const deletedVariants = await VariantServices.deleteVariantsByProductID(id);
        
        // Clean up media files from deleted variants
        if (deletedVariants && Array.isArray(deletedVariants)) {
            for (const variant of deletedVariants) {
                if (variant.media && Array.isArray(variant.media) && variant.media.length > 0) {
                    await S3FileController.deleteMultipleFilesFromS3(variant.media);
                }
            }
        }
    } else {
        // Delete barcode for standalone products
        await Barcode.findOneAndDelete({ product: id });
        
        // Clean up media files for standalone products
        if (product.media && Array.isArray(product.media) && product.media.length > 0) {
            await S3FileController.deleteMultipleFilesFromS3(product.media);
        }
    }
    
    sendResponse(res, deletedProduct, 'Product deleted successfully');
});

const getAllProducts = wrapAsync(async (req, res) => {
    const { 
        page = 1, 
        limit = 10, 
        search = '', 
        category = '', 
        subcategory = '', 
        sortBy = 'createdAt', 
        sortOrder = 'desc' 
    } = res.locals.jsonReq;
    const user = req.user;
    
    const organizationFilter = createOrganizationFilter(user);
    const filter = {
        ...organizationFilter,
        isStandalone: false // Only get products with variants
    };
    
    // Add category and subcategory filters if provided
    if (category) {
        filter.categories = category;
    }
    if (subcategory) {
        filter.subcategories = subcategory;
    }
    
    const products = await ProductServices.getAllProducts({ 
        filter, 
        page: parseInt(page), 
        limit: parseInt(limit), 
        search,
        sortBy,
        sortOrder
    });
    return sendResponse(res, products, '');
});

const getStandaloneProducts = wrapAsync(async (req, res) => {
    const { 
        page = 1, 
        limit = 10, 
        search = '', 
        category = '', 
        subcategory = '', 
        sortBy = 'createdAt', 
        sortOrder = 'desc' 
    } = res.locals.jsonReq;
    const user = req.user;
    
    const organizationFilter = createOrganizationFilter(user);
    const filter = {
        ...organizationFilter,
        isStandalone: true // Only get standalone products
    };
    
    // Add category and subcategory filters if provided
    if (category) {
        filter.categories = category;
    }
    if (subcategory) {
        filter.subcategories = subcategory;
    }
    
    const products = await ProductServices.getStandaloneProducts({ 
        filter,
        page: parseInt(page), 
        limit: parseInt(limit), 
        search,
        sortBy,
        sortOrder
    });
    return sendResponse(res, products, '');
});

const getProduct = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const product = await ProductServices.getProduct({ _id: id });
    if (!product) throw new ErrorHandler(404, 'Product not found');
    
    validateOrganizationOwnership(user, product);
    
    sendResponse(res, product, '');
});

const getByBarcode = wrapAsync(async (req, res) => {
    const { barcode } = req.params;
    const user = req.user;
    
    const barcodeDoc = await Barcode.findOne({ barcodeNumber: barcode }).lean();
    if (!barcodeDoc) throw new ErrorHandler(404, 'Barcode not found, make sure the barcode is correct');
    
    let product;
    if (barcodeDoc.variant) {
        // Get variant with populated barcode
        const variant = await Variant.findOne({ _id: barcodeDoc.variant }).lean();
        if (!variant) throw new ErrorHandler(404, 'Product variant not found');
        product = await ProductServices.getProduct({ _id: variant.product });
    } else if (barcodeDoc.product) {
        // Get standalone product
        product = await ProductServices.getProduct({ _id: barcodeDoc.product });
    }
    
    if (!product) throw new ErrorHandler(404, 'Product not found');
    
    validateOrganizationOwnership(user, product);
    
    sendResponse(res, product, '');
});

module.exports = {
    createProduct,
    updateProduct,
    deleteProduct,
    getAllProducts,
    getStandaloneProducts,
    getProduct,
    getByBarcode
};
