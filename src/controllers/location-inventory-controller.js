const mongoose = require('mongoose');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');
const Barcode = require('../models/barcode-model');
const Variant = require('../models/variant-model');
const Product = require('../models/product-model');
const Category = require('../models/category-model');
const Subcategory = require('../models/subcategory-model');
const BranchInventory = require('../models/BranchInventory');
const WarehouseInventory = require('../models/warehouse-inventory-model');

const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

/**
 * Sum quantities per barcode from inventory rows (multiple rows may share a barcode across branches).
 * @returns {{ primaryMap: Record<string, number>, combinedMap: Record<string, number>|null }}
 *   primaryMap: qty for the active scope (single location, or fulfillment when saleSource is both).
 *   combinedMap: when saleSource is 'both', total qty across all branches + warehouses; else null.
 */
async function buildInventoryMapsForInvoiceSearch({
    saleSource,
    sourceId,
    fulfillmentSaleSource,
    fulfillmentSourceId,
    allBarcodes,
    organizationFilter,
    notDeleted,
    BranchInventory,
    WarehouseInventory
}) {
    const sumRows = (rows) => {
        const m = {};
        for (const inv of rows) {
            const k = String(inv.barcode);
            m[k] = (m[k] || 0) + (inv.quantity || 0);
        }
        return m;
    };

    let combinedMap = null;
    let primaryMap = {};

    if (saleSource === 'both') {
        const [bRows, wRows] = await Promise.all([
            BranchInventory.find({
                ...organizationFilter,
                ...notDeleted,
                barcode: { $in: allBarcodes }
            }).lean(),
            WarehouseInventory.find({
                ...organizationFilter,
                ...notDeleted,
                barcode: { $in: allBarcodes }
            }).lean()
        ]);
        const bMap = sumRows(bRows);
        const wMap = sumRows(wRows);
        combinedMap = { ...bMap };
        for (const [k, v] of Object.entries(wMap)) {
            combinedMap[k] = (combinedMap[k] || 0) + v;
        }

        const hasFulfill =
            fulfillmentSourceId &&
            (fulfillmentSaleSource === 'branch' || fulfillmentSaleSource === 'warehouse');
        if (hasFulfill) {
            if (fulfillmentSaleSource === 'warehouse') {
                const rows = await WarehouseInventory.find({
                    ...organizationFilter,
                    ...notDeleted,
                    barcode: { $in: allBarcodes },
                    warehouse: fulfillmentSourceId
                }).lean();
                primaryMap = sumRows(rows);
            } else {
                const rows = await BranchInventory.find({
                    ...organizationFilter,
                    ...notDeleted,
                    barcode: { $in: allBarcodes },
                    branch: fulfillmentSourceId
                }).lean();
                primaryMap = sumRows(rows);
            }
        } else {
            primaryMap = { ...combinedMap };
        }
    } else if (saleSource === 'warehouse') {
        if (!sourceId) {
            primaryMap = {};
        } else {
            const rows = await WarehouseInventory.find({
                ...organizationFilter,
                ...notDeleted,
                barcode: { $in: allBarcodes },
                warehouse: sourceId
            }).lean();
            primaryMap = sumRows(rows);
        }
    } else {
        const rows = await BranchInventory.find({
            ...organizationFilter,
            ...notDeleted,
            barcode: { $in: allBarcodes },
            ...(sourceId ? { branch: sourceId } : {})
        }).lean();
        primaryMap = sumRows(rows);
    }

    return { primaryMap, combinedMap };
}

/**
 * Variant rows for invoice search: $lookup products so name/description/category matches always work
 * (variant collection only stores product ObjectId). Unions barcode partial matches.
 */
async function loadVariantsForInvoiceSearch({
    variantBaseFilter,
    organizationFilter,
    trimmedSearch,
    subcategoryFilterId,
    subcategoryVariantProductIds,
    fetchCap,
    notDeleted,
    Category,
    Subcategory,
    Barcode,
    Variant,
    mongoose
}) {
    if (!trimmedSearch && !subcategoryFilterId) {
        return Variant.find(variantBaseFilter)
            .populate({
                path: 'product',
                populate: [{ path: 'categories' }, { path: 'subcategories' }]
            })
            .populate('barcode')
            .sort({ updatedAt: -1 })
            .limit(fetchCap)
            .lean();
    }

    if (!trimmedSearch && subcategoryFilterId) {
        if (!subcategoryVariantProductIds.length) return [];
        return Variant.find({
            ...variantBaseFilter,
            product: { $in: subcategoryVariantProductIds }
        })
            .populate({
                path: 'product',
                populate: [{ path: 'categories' }, { path: 'subcategories' }]
            })
            .populate('barcode')
            .sort({ updatedAt: -1 })
            .limit(fetchCap)
            .lean();
    }

    const variantIdSet = new Set();
    const rx = escapeRegExp(trimmedSearch);
    const regexOpts = { $regex: rx, $options: 'i' };

    const pipeline = [
        { $match: variantBaseFilter },
        {
            $lookup: {
                from: 'products',
                localField: 'product',
                foreignField: '_id',
                as: 'p'
            }
        },
        { $unwind: '$p' }
    ];

    if (subcategoryFilterId) {
        if (!subcategoryVariantProductIds.length) {
            return [];
        }
        pipeline.push({
            $match: {
                product: { $in: subcategoryVariantProductIds }
            }
        });
    }

    const orCond = [
        { 'p.name': regexOpts },
        { 'p.description': regexOpts },
        { size: regexOpts },
        { design: regexOpts },
        { colour: regexOpts },
        { material: regexOpts },
        { unit: regexOpts }
    ];
    const lenNum = Number(trimmedSearch);
    if (!Number.isNaN(lenNum)) {
        orCond.push({ length: lenNum });
    }
    const num = Number(trimmedSearch);
    if (!Number.isNaN(num)) {
        orCond.push({ 'p.salePrice': num }, { 'p.purchasePrice': num });
    }

    const [cats, subcats] = await Promise.all([
        Category.find({ ...organizationFilter, ...notDeleted, name: regexOpts }).select('_id').lean(),
        Subcategory.find({ ...organizationFilter, ...notDeleted, name: regexOpts }).select('_id').lean()
    ]);
    if (cats.length) {
        orCond.push({ 'p.categories': { $in: cats.map((c) => c._id) } });
    }
    if (subcats.length) {
        orCond.push({ 'p.subcategories': { $in: subcats.map((s) => s._id) } });
    }

    pipeline.push({ $match: { $or: orCond } });
    pipeline.push({ $sort: { updatedAt: -1 } });
    pipeline.push({ $limit: fetchCap });
    pipeline.push({ $project: { _id: 1 } });

    const aggRows = await Variant.aggregate(pipeline);
    const aggOrder = new Map();
    aggRows.forEach((r, i) => aggOrder.set(r._id.toString(), i));
    aggRows.forEach((r) => variantIdSet.add(r._id.toString()));

    const digitsOnly = trimmedSearch.replace(/\D/g, '');
    if (digitsOnly.length >= 1) {
        const barcodeQuery = {
            ...organizationFilter,
            ...notDeleted,
            variant: { $exists: true, $ne: null },
            $expr: {
                $regexMatch: {
                    input: { $toString: '$barcodeNumber' },
                    regex: escapeRegExp(digitsOnly)
                }
            }
        };
        const varBarcodes = await Barcode.find(barcodeQuery).select('variant').lean();
        varBarcodes.forEach((b) => {
            if (b.variant) variantIdSet.add(b.variant.toString());
        });
    }

    if (variantIdSet.size === 0) {
        return [];
    }

    let oidList = [...variantIdSet].map((id) => new mongoose.Types.ObjectId(id));

    if (subcategoryFilterId) {
        if (!subcategoryVariantProductIds.length) return [];
        const allowed = await Variant.find({
            _id: { $in: oidList },
            product: { $in: subcategoryVariantProductIds }
        })
            .select('_id')
            .lean();
        oidList = allowed.map((v) => v._id);
        if (oidList.length === 0) return [];
    }

    const variants = await Variant.find({ _id: { $in: oidList } })
        .populate({
            path: 'product',
            populate: [{ path: 'categories' }, { path: 'subcategories' }]
        })
        .populate('barcode')
        .lean();

    variants.sort((a, b) => {
        const ai = aggOrder.has(a._id.toString()) ? aggOrder.get(a._id.toString()) : 999999;
        const bi = aggOrder.has(b._id.toString()) ? aggOrder.get(b._id.toString()) : 999999;
        if (ai !== bi) return ai - bi;
        return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

    return variants.slice(0, fetchCap);
}

// Search variants and standalone products with location-based inventory.
// Resolves product name / category / subcategory / barcode via Product + Barcode collections (variant.product is an ObjectId only).
const searchVariantsByLocation = wrapAsync(async (req, res) => {
    const {
        search = '',
        page = 1,
        limit = 20,
        saleSource = 'both',
        sourceId = '',
        fulfillmentSaleSource,
        fulfillmentSourceId,
        subcategoryId = ''
    } = res.locals.jsonReq;
    const user = req.user;

    const organizationFilter = createOrganizationFilter(user);
    const trimmedSearch = typeof search === 'string' ? search.trim() : '';
    const subcategoryFilterId =
        subcategoryId && mongoose.Types.ObjectId.isValid(subcategoryId)
            ? new mongoose.Types.ObjectId(subcategoryId)
            : null;

    const notDeleted = { isDeleted: { $ne: true } };
    const productBaseFilter = { ...organizationFilter, ...notDeleted };
    const variantBaseFilter = { ...organizationFilter, ...notDeleted };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const fetchCap = Math.min(400, Math.max(limitNum * 30, 80));

    let subcategoryVariantProductIds = null;
    let subcategoryStandaloneProductIds = null;
    if (subcategoryFilterId) {
        const [vProds, sProds] = await Promise.all([
            Product.find({
                ...productBaseFilter,
                subcategories: subcategoryFilterId,
                isStandalone: { $ne: true }
            })
                .select('_id')
                .lean(),
            Product.find({
                ...productBaseFilter,
                subcategories: subcategoryFilterId,
                isStandalone: true
            })
                .select('_id')
                .lean()
        ]);
        subcategoryVariantProductIds = vProds.map((p) => p._id);
        subcategoryStandaloneProductIds = sProds.map((p) => p._id);
    }

    let standaloneProductIdsFromText = null;
    let standaloneProductIdsFromBarcode = [];

    if (trimmedSearch) {
        const searchRegex = new RegExp(escapeRegExp(trimmedSearch), 'i');
        const digitsOnly = trimmedSearch.replace(/\D/g, '');

        const [cats, subcats] = await Promise.all([
            Category.find({ ...organizationFilter, ...notDeleted, name: searchRegex }).select('_id').lean(),
            Subcategory.find({ ...organizationFilter, ...notDeleted, name: searchRegex }).select('_id').lean()
        ]);
        const catIds = cats.map((c) => c._id);
        const subcatIdsFromName = subcats.map((s) => s._id);

        const productTextOr = [{ name: searchRegex }, { description: searchRegex }];
        if (catIds.length) {
            productTextOr.push({ categories: { $in: catIds } });
        }
        if (subcatIdsFromName.length) {
            productTextOr.push({ subcategories: { $in: subcatIdsFromName } });
        }

        const numericCandidate = Number(trimmedSearch);
        if (!Number.isNaN(numericCandidate)) {
            productTextOr.push({ salePrice: numericCandidate });
            productTextOr.push({ purchasePrice: numericCandidate });
        }

        const standaloneTextProducts = await Product.find({
            ...productBaseFilter,
            isStandalone: true,
            $or: productTextOr
        })
            .select('_id')
            .lean();
        standaloneProductIdsFromText = standaloneTextProducts.map((p) => p._id);

        if (digitsOnly.length >= 1) {
            const barcodeQuery = {
                ...organizationFilter,
                ...notDeleted,
                $expr: {
                    $regexMatch: {
                        input: { $toString: '$barcodeNumber' },
                        regex: escapeRegExp(digitsOnly)
                    }
                }
            };
            const prodBarcodes = await Barcode.find({
                ...barcodeQuery,
                product: { $exists: true, $ne: null }
            })
                .select('product')
                .lean();
            standaloneProductIdsFromBarcode = prodBarcodes.map((b) => b.product).filter(Boolean);
        }
    }

    const intersectIds = (ids, allowed) => {
        if (!allowed || allowed.length === 0) {
            return [];
        }
        const set = new Set(allowed.map((id) => String(id)));
        return ids.filter((id) => set.has(String(id)));
    };

    let scopedStandaloneTextIds = standaloneProductIdsFromText;
    if (standaloneProductIdsFromText && subcategoryFilterId) {
        scopedStandaloneTextIds = intersectIds(standaloneProductIdsFromText, subcategoryStandaloneProductIds);
    }

    let scopedStandaloneBarcodeIds = standaloneProductIdsFromBarcode;
    if (standaloneProductIdsFromBarcode.length && subcategoryFilterId) {
        scopedStandaloneBarcodeIds = intersectIds(standaloneProductIdsFromBarcode, subcategoryStandaloneProductIds);
    }

    let standaloneSearchQuery;
    if (!trimmedSearch && !subcategoryFilterId) {
        standaloneSearchQuery = { ...productBaseFilter, isStandalone: true };
    } else if (!trimmedSearch && subcategoryFilterId) {
        if (!subcategoryStandaloneProductIds.length) {
            standaloneSearchQuery = { _id: { $in: [] } };
        } else {
            standaloneSearchQuery = {
                ...productBaseFilter,
                isStandalone: true,
                _id: { $in: subcategoryStandaloneProductIds }
            };
        }
    } else {
        const searchRegex = new RegExp(escapeRegExp(trimmedSearch), 'i');
        const orParts = [
            { name: searchRegex },
            { description: searchRegex },
            { size: searchRegex },
            { design: searchRegex },
            { colour: searchRegex },
            { material: searchRegex },
            { unit: searchRegex }
        ];
        const lenNum = Number(trimmedSearch);
        if (!Number.isNaN(lenNum)) {
            orParts.push({ length: lenNum });
        }
        const numericCandidate = Number(trimmedSearch);
        if (!Number.isNaN(numericCandidate)) {
            orParts.push({ salePrice: numericCandidate });
            orParts.push({ purchasePrice: numericCandidate });
        }
        if (scopedStandaloneTextIds && scopedStandaloneTextIds.length > 0) {
            orParts.push({ _id: { $in: scopedStandaloneTextIds } });
        }
        if (scopedStandaloneBarcodeIds.length > 0) {
            orParts.push({ _id: { $in: scopedStandaloneBarcodeIds } });
        }

        const andClauses = [{ ...productBaseFilter, isStandalone: true }, { $or: orParts }];
        if (subcategoryFilterId) {
            if (!subcategoryStandaloneProductIds.length) {
                andClauses.push({ _id: { $in: [] } });
            } else {
                andClauses.push({ _id: { $in: subcategoryStandaloneProductIds } });
            }
        }
        standaloneSearchQuery = { $and: andClauses };
    }

    try {
        const [variants, standaloneProducts] = await Promise.all([
            loadVariantsForInvoiceSearch({
                variantBaseFilter,
                organizationFilter,
                trimmedSearch,
                subcategoryFilterId,
                subcategoryVariantProductIds,
                fetchCap,
                notDeleted,
                Category,
                Subcategory,
                Barcode,
                Variant,
                mongoose
            }),
            Product.find(standaloneSearchQuery)
                .populate('categories')
                .populate('subcategories')
                .populate('barcode')
                .sort({ updatedAt: -1 })
                .limit(fetchCap)
                .lean()
        ]);

        const productIdsWithVariants = variants
            .map((v) => v.product && v.product._id && v.product._id.toString())
            .filter(Boolean);
        const filteredStandaloneProducts = standaloneProducts.filter(
            (product) => !productIdsWithVariants.includes(product._id.toString())
        );

        const allBarcodes = [
            ...variants.map((v) => v.barcode?._id).filter(Boolean),
            ...filteredStandaloneProducts.map((p) => p.barcode?._id).filter(Boolean)
        ];

        const { primaryMap, combinedMap } = await buildInventoryMapsForInvoiceSearch({
            saleSource,
            sourceId,
            fulfillmentSaleSource,
            fulfillmentSourceId,
            allBarcodes,
            organizationFilter,
            notDeleted,
            BranchInventory,
            WarehouseInventory
        });

        const variantsWithBarcode = variants.filter((v) => v.barcode?._id);
        const standaloneWithBarcode = filteredStandaloneProducts.filter((p) => p.barcode?._id);

        const variantResults = variantsWithBarcode.map((variant) => {
            const bid = String(variant.barcode._id);
            const qtyPrimary = primaryMap[bid] ?? 0;
            const qtyAll = combinedMap ? (combinedMap[bid] ?? 0) : undefined;
            return {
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
                availableQty: qtyPrimary,
                ...(saleSource === 'both' && qtyAll !== undefined
                    ? { availableQtyAllLocations: qtyAll }
                    : {}),
                createdAt: variant.createdAt,
                updatedAt: variant.updatedAt
            };
        });

        const standaloneResults = standaloneWithBarcode.map((product) => {
            const bid = String(product.barcode._id);
            const qtyPrimary = primaryMap[bid] ?? 0;
            const qtyAll = combinedMap ? (combinedMap[bid] ?? 0) : undefined;
            return {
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
                availableQty: qtyPrimary,
                ...(saleSource === 'both' && qtyAll !== undefined
                    ? { availableQtyAllLocations: qtyAll }
                    : {}),
                createdAt: product.createdAt,
                updatedAt: product.updatedAt
            };
        });

        const combinedResults = [...variantResults, ...standaloneResults];
        const totalWithStock = combinedResults.length;
        const start = (pageNum - 1) * limitNum;
        const paginatedResults = combinedResults.slice(start, start + limitNum);

        sendResponse(res, {
            results: paginatedResults,
            pagination: {
                total: totalWithStock,
                page: pageNum,
                limit: limitNum,
                totalPages: Math.ceil(totalWithStock / limitNum) || 1,
                hasNext: pageNum < Math.ceil(totalWithStock / limitNum),
                hasPrev: pageNum > 1
            }
        });
    } catch (error) {
        throw new ErrorHandler(500, `Location-based search failed: ${error.message}`);
    }
});

// Search by barcode with location-based inventory
const searchBarcodeByLocation = wrapAsync(async (req, res) => {
    const {
        barcode,
        saleSource = 'both',
        sourceId = '',
        fulfillmentSaleSource,
        fulfillmentSourceId
    } = res.locals.jsonReq;
    const user = req.user;
    const notDeleted = { isDeleted: { $ne: true } };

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
                    createdAt: product.createdAt,
                    updatedAt: product.updatedAt
                };
            }
        }
        
        if (!result) {
            throw new ErrorHandler(404, 'Product not found for this barcode');
        }

        const { primaryMap, combinedMap } = await buildInventoryMapsForInvoiceSearch({
            saleSource,
            sourceId,
            fulfillmentSaleSource,
            fulfillmentSourceId,
            allBarcodes: [barcodeDoc._id],
            organizationFilter,
            notDeleted,
            BranchInventory,
            WarehouseInventory
        });
        const bid = String(barcodeDoc._id);
        const qtyPrimary = primaryMap[bid] ?? 0;
        const qtyAll = combinedMap ? (combinedMap[bid] ?? 0) : undefined;
        result.availableQty = qtyPrimary;
        if (saleSource === 'both' && qtyAll !== undefined) {
            result.availableQtyAllLocations = qtyAll;
        }
        
        sendResponse(res, result);
        
    } catch (error) {
        if (error instanceof ErrorHandler) {
            throw error;
        }
        throw new ErrorHandler(500, `Location-based barcode search failed: ${error.message}`);
    }
});

// Search by barcode and get inventory across all locations (warehouse and branch)
const searchBarcodeInventoryAllLocations = wrapAsync(async (req, res) => {
    const { barcode } = res.locals.jsonReq;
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
        
        let productData = null;
        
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
                .lean();
                
            if (variant) {
                productData = {
                    _id: variant._id,
                    type: 'variant',
                    product: variant.product,
                    barcode: barcodeDoc,
                    size: variant.size,
                    design: variant.design,
                    colour: variant.colour,
                    material: variant.material,
                    length: variant.length,
                    unit: variant.unit,
                    purchasePrice: variant.purchasePrice,
                    salePrice: variant.salePrice,
                    media: variant.media,
                    createdAt: variant.createdAt,
                    updatedAt: variant.updatedAt
                };
            }
        } else if (barcodeDoc.product) {
            // Get standalone product
            const product = await Product.findById(barcodeDoc.product)
                .populate('categories')
                .populate('subcategories')
                .lean();
                
            if (product) {
                productData = {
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
                    barcode: barcodeDoc,
                    size: product.size,
                    design: product.design,
                    colour: product.colour,
                    material: product.material,
                    length: product.length,
                    unit: product.unit,
                    purchasePrice: product.purchasePrice,
                    salePrice: product.salePrice,
                    media: product.media,
                    createdAt: product.createdAt,
                    updatedAt: product.updatedAt
                };
            }
        }
        
        if (!productData) {
            throw new ErrorHandler(404, 'Product not found for this barcode');
        }
        
        // Get all warehouse inventory for this barcode
        const warehouseInventories = await WarehouseInventory.find({
            barcode: barcodeDoc._id
        }).populate('warehouse').lean();
        
        // Get all branch inventory for this barcode
        const branchInventories = await BranchInventory.find({
            barcode: barcodeDoc._id
        }).populate('branch').lean();
        
        // Transform warehouse inventory data
        const warehouseData = warehouseInventories.map(inv => ({
            _id: inv._id,
            locationType: 'warehouse',
            location: inv.warehouse,
            quantity: inv.quantity || 0,
            createdAt: inv.createdAt,
            updatedAt: inv.updatedAt
        }));
        
        // Transform branch inventory data
        const branchData = branchInventories.map(inv => ({
            _id: inv._id,
            locationType: 'branch',
            location: inv.branch,
            quantity: inv.quantity || 0,
            createdAt: inv.createdAt,
            updatedAt: inv.updatedAt
        }));
        
        // Calculate total quantities
        const totalWarehouseQty = warehouseData.reduce((sum, inv) => sum + inv.quantity, 0);
        const totalBranchQty = branchData.reduce((sum, inv) => sum + inv.quantity, 0);
        const totalQty = totalWarehouseQty + totalBranchQty;
        
        const result = {
            product: productData,
            inventory: {
                warehouse: warehouseData,
                branch: branchData,
                totals: {
                    warehouse: totalWarehouseQty,
                    branch: totalBranchQty,
                    total: totalQty
                }
            }
        };
        
        sendResponse(res, result);
        
    } catch (error) {
        if (error instanceof ErrorHandler) {
            throw error;
        }
        throw new ErrorHandler(500, `Barcode inventory search failed: ${error.message}`);
    }
});

module.exports = {
    searchVariantsByLocation,
    searchBarcodeByLocation,
    searchBarcodeInventoryAllLocations
};
