const Barcode = require('../models/barcode-model');
const Variant = require('../models/variant-model');
const Product = require('../models/product-model');

const createProductVariant = async (postData) => {
    const variant = await Variant.create(postData);
    return await Variant.findById(variant._id).populate('product').populate('barcode').lean();
};

const getAllProductVariants = async (query = {}) => {
    const { page = 1, limit = 10, search = '' } = query;

    // Build search query
    let searchQuery = {};
    if (search) {
        searchQuery = {
            $or: [
                { size: { $regex: search, $options: 'i' } },
                { design: { $regex: search, $options: 'i' } },
                { colour: { $regex: search, $options: 'i' } },
                { material: { $regex: search, $options: 'i' } }
            ]
        };
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get total count for pagination
    const totalVariants = await Variant.countDocuments(searchQuery);

    const variants = await Variant.find(searchQuery).skip(skip).limit(limit).populate('product').sort({ createdAt: -1 }).populate('barcode').lean();

    return {
        variants,
        pagination: {
            total: totalVariants,
            page,
            limit,
            totalPages: Math.ceil(totalVariants / limit),
            hasNext: page < Math.ceil(totalVariants / limit),
            hasPrev: page > 1
        }
    };
};

const getAllBarcodes = async (query = {}) => {
    // Get variants with barcodes (schema uses `colour`, not `color`)
    const variants = await Variant.find(query)
        .populate({
            path: 'barcode',
            select: 'barcodeNumber' // _id is included by default
        })
        .populate({
            path: 'product',
            select: 'name' // _id is included by default
        })
        .select('product barcode size design length width colour material salePrice purchasePrice')
        .lean();

    // Get standalone products with barcodes
    const Product = require('../models/product-model');
    const standaloneProducts = await Product.find(query)
        .populate({
            path: 'barcode',
            select: 'barcodeNumber' // _id is included by default
        })
        .select('name barcode salePrice purchasePrice size design colour material')
        .lean();

    // Process variants
    const variantResults = variants.map((variant) => ({
        barcodeId: variant.barcode?._id,
        barcodeNumber: variant.barcode?.barcodeNumber,
        productId: variant.product?._id,
        productName: variant.product?.name,
        type: 'variant',
        variantDetails: {
            size: variant.size,
            design: variant.design,
            length: variant.length,
            width: variant.width,
            colour: variant.colour,
            material: variant.material,
            salePrice: variant.salePrice,
            purchasePrice: variant.purchasePrice
        }
    }));

    // Process standalone products
    const standaloneResults = standaloneProducts
        .filter((product) => product.barcode) // Only include products with barcodes
        .map((product) => ({
            barcodeId: product.barcode?._id,
            barcodeNumber: product.barcode?.barcodeNumber,
            productId: product._id,
            productName: product.name,
            type: 'standalone',
            variantDetails: {
                size: product.size,
                design: product.design,
                colour: product.colour,
                material: product.material,
                salePrice: product.salePrice,
                purchasePrice: product.purchasePrice
            }
        }));

    // Combine and sort by barcode number
    return [...variantResults, ...standaloneResults].sort((a, b) => a.barcodeNumber - b.barcodeNumber);
};

const getProductVariant = async (id) => {
    return await Variant.findById(id).populate('product').populate('barcode').lean();
};

const getProductVariantsByProductID = async (id) => {
    return await Variant.find({ product: id }).populate('product').sort({ createdAt: -1 }).populate('barcode').lean();
};

const updateProductVariantByID = async (id, update) => {
    const variant = await Variant.findByIdAndUpdate(id, update, { new: true });
    return await Variant.findById(variant._id).populate('product').populate('barcode').lean();
};

const deleteProductVariantByID = async (id) => {
    // Delete the barcode associated with the product variant
    await Barcode.findOneAndDelete({ variant: id });
    return await Variant.findByIdAndDelete(id);
};

const deleteVariantsByProductID = async (productID) => {
    // Fetch all variants for the product
    const variants = await Variant.find({ product: productID });

    // Extract variant IDs
    const variantIDs = variants.map((variant) => variant._id);

    // Delete the barcodes associated with the product variants
    await Barcode.deleteMany({ variant: { $in: variantIDs } });

    // Delete the variants themselves
    await Variant.deleteMany({ product: productID });

    // Return the variants that were deleted (for media cleanup)
    return variants;
};

const findProductVariantByBarcode = async (barcode) => {
    return await Variant.findOne({ barcode }).populate('product').populate('barcode').lean();
};

const getPaginatedBarcodes = async (page = 1, limit = 10, query = {}) => {
    const { organizationFilter, ...otherFilters } = query;

    let variantQuery = { ...organizationFilter, ...otherFilters };
    let standaloneQuery = { ...organizationFilter, isStandalone: true, ...otherFilters };

    if (otherFilters['barcode.barcodeNumber']) {
        const barcodeNumber = otherFilters['barcode.barcodeNumber'];
        delete variantQuery['barcode.barcodeNumber'];
        delete standaloneQuery['barcode.barcodeNumber'];
    }

    const [variants, standaloneProducts] = await Promise.all([
        Variant.find(variantQuery).populate('product').populate('barcode').sort({ createdAt: -1 }).lean(),
        Product.find(standaloneQuery).populate('barcode').sort({ createdAt: -1 }).lean()
    ]);

    let variantResults = variants
        .filter((variant) => variant.barcode && variant.barcode.barcodeNumber && variant.product)
        .map((variant) => ({
            barcodeId: variant.barcode._id,
            barcodeNumber: variant.barcode.barcodeNumber,
            productId: variant.product._id,
            productName: variant.product.name,
            type: 'variant',
            variantDetails: {
                size: variant.size,
                color: variant.colour,
                material: variant.material,
                salePrice: variant.salePrice
            }
        }));

    // Process standalone products - only include those with valid barcodes
    let standaloneResults = standaloneProducts
        .filter((product) => product.barcode && product.barcode.barcodeNumber)
        .map((product) => ({
            barcodeId: product.barcode._id,
            barcodeNumber: product.barcode.barcodeNumber,
            productId: product._id,
            productName: product.name,
            type: 'standalone',
            variantDetails: {
                salePrice: product.salePrice
            }
        }));

    // Apply barcode number filtering if search is active
    if (otherFilters['barcode.barcodeNumber']) {
        const searchBarcodeNumber = otherFilters['barcode.barcodeNumber'].toString();

        variantResults = variantResults.filter((variant) => variant.barcodeNumber.toString().includes(searchBarcodeNumber));
        standaloneResults = standaloneResults.filter((product) => product.barcodeNumber.toString().includes(searchBarcodeNumber));
    }

    const combinedResults = [...variantResults, ...standaloneResults]
        .filter((item) => item.barcodeNumber !== undefined && item.barcodeNumber !== null)
        .sort((a, b) => {
            const aNum = parseInt(a.barcodeNumber) || 0;
            const bNum = parseInt(b.barcodeNumber) || 0;
            return aNum - bNum;
        });

    const skip = (page - 1) * limit;
    const paginatedResults = combinedResults.slice(skip, skip + limit);

    return paginatedResults;
};

const ProductVariantServices = {
    createProductVariant,
    getAllProductVariants,
    getProductVariant,
    updateProductVariantByID,
    deleteProductVariantByID,
    getProductVariantsByProductID,
    deleteVariantsByProductID,
    findProductVariantByBarcode,
    getAllBarcodes,
    getPaginatedBarcodes
};

module.exports = ProductVariantServices;
