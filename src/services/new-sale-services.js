const Sale = require('../models/new-sales-model');

const createSale = async (postData) => {
    return await Sale.create(postData);
};

const getAllSales = async (filter = {}, options = {}) => {
    const { limit, page } = options;

    let query = Sale.find(filter)
        .populate({
            path: 'branch',
            select: 'name'
        })
        .populate({
            path: 'warehouse',
            select: 'name'
        })
        .populate({
            path: 'customer',
            select: 'name phone'
        })
        .populate({
            path: 'salesman',
            select: 'name phone'
        })
        .populate({
            path: 'addedBy',
            select: 'name'
        })
        .lean()
        .sort({ createdAt: -1 });

    let total = await Sale.countDocuments(filter);

    if (limit && page) {
        const parsedLimit = parseInt(limit, 10);
        const parsedPage = parseInt(page, 10);
        const skip = (parsedPage - 1) * parsedLimit;

        query = query.skip(skip).limit(parsedLimit);

        const sales = await query;

        return {
            sales,
            pagination: {
                totalItems: total,
                currentPage: parsedPage,
                itemsPerPage: parsedLimit,
                totalPages: Math.ceil(total / parsedLimit),
                hasNextPage: parsedPage < Math.ceil(total / parsedLimit),
                hasPreviousPage: parsedPage > 1
            }
        };
    }

    const sales = await query;

    return {
        sales,
        pagination: null // or undefined if you prefer not returning it at all
    };
};

const getSaleById = async (id) => {
    const sale = await Sale.findById(id)
        .populate('branch')
        .populate('addedBy')
        .populate('customer')
        .populate('salesman')
        .lean();

    // Manually populate variants/products and barcodes for each sale line
    if (sale && sale.saleLines) {
        const Barcode = require('../models/barcode-model');
        const Variant = require('../models/variant-model');
        const Product = require('../models/product-model');
        
        for (const saleLine of sale.saleLines) {
            if (saleLine.variant) {
                // First try to populate as a Variant
                let variantDoc = await Variant.findById(saleLine.variant).lean();
                
                if (variantDoc) {
                    // It's a variant - populate the product
                    const productDoc = await Product.findById(variantDoc.product).lean();
                    if (productDoc) {
                        variantDoc.product = productDoc;
                    }
                    saleLine.variant = variantDoc;
                } else {
                    // Try to populate as a standalone Product
                    let productDoc = await Product.findById(saleLine.variant).lean();
                    if (productDoc && productDoc.isStandalone) {
                        saleLine.variant = productDoc;
                    }
                }
                
                // Find and attach barcode for this variant/product
                const barcode = await Barcode.findOne({
                    $or: [
                        { variant: saleLine.variant._id },
                        { product: saleLine.variant._id }
                    ]
                }).lean();
                
                if (barcode) {
                    saleLine.variant.barcode = barcode;
                }
            }
        }
    }

    return sale;
};

const updateSaleById = async (id, updateData) => {
    const sale = await Sale.findById(id);
    Object.assign(sale, updateData);
    await sale.save();
    return sale;
};

const deleteSaleById = async (id) => {
    return await Sale.findByIdAndDelete(id);
};

const getSalesByFilter = async (query) => {
    // First get parent sales to avoid duplicates from updates
    const parentQuery = { ...query, isParentSale: true };
    
    const parentSales = await Sale.find(parentQuery)
        .populate({
            path: 'branch',
            select: 'name'
        })
        .populate({
            path: 'warehouse',
            select: 'name'
        })
        .populate({
            path: 'customer',
            select: 'name phone'
        })
        .populate({
            path: 'salesman',
            select: 'name phone'
        })
        .populate({
            path: 'addedBy',
            select: 'name'
        })
        .sort({ createdAt: -1 })
        .lean();

    // For each parent sale, get the most recent child sale to get current state
    const sales = await Promise.all(parentSales.map(async (parentSale) => {
        const latestChildSale = await Sale.findOne({
            parentSale: parentSale._id,
            organization: parentSale.organization
        })
        .populate({
            path: 'branch',
            select: 'name'
        })
        .populate({
            path: 'warehouse',
            select: 'name'
        })
        .populate({
            path: 'customer',
            select: 'name phone'
        })
        .populate({
            path: 'salesman',
            select: 'name phone'
        })
        .populate({
            path: 'addedBy',
            select: 'name'
        })
        .sort({ createdAt: -1 })
        .lean();

        // Return the latest child sale if it exists, otherwise return the parent sale
        return latestChildSale || parentSale;
    }));

    return sales;
};

// New comprehensive function for filtering and searching sales
const getAllSalesWithFilters = async (filter = {}, options = {}) => {
    const { limit = 10, page = 1, sort = { createdAt: -1 } } = options;

    const parsedLimit = parseInt(limit, 10);
    const parsedPage = parseInt(page, 10);
    const skip = (parsedPage - 1) * parsedLimit;

    // First get parent sales to avoid duplicates from updates
    const parentFilter = { ...filter, isParentSale: true };
    
    // Build the query with optimized population for ViewSales
    let query = Sale.find(parentFilter)
        .populate({
            path: 'branch',
            select: 'name'
        })
        .populate({
            path: 'warehouse',
            select: 'name'
        })
        .populate({
            path: 'customer',
            select: 'name phone'
        })
        .populate({
            path: 'salesman',
            select: 'name phone'
        })
        .populate({
            path: 'addedBy',
            select: 'name'
        })
        .populate({
            path: 'customerPayment',
            select: 'paymentStatus paidAmount amountLeft'
        })
        .lean()
        .sort(sort);

    // Get total count for pagination (only parent sales)
    const total = await Sale.countDocuments(parentFilter);

    // Apply pagination
    query = query.skip(skip).limit(parsedLimit);

    const parentSales = await query;

    // For each parent sale, get the most recent child sale to get current state
    const sales = await Promise.all(parentSales.map(async (parentSale) => {
        const latestChildSale = await Sale.findOne({
            parentSale: parentSale._id,
            organization: parentSale.organization
        })
        .populate({
            path: 'branch',
            select: 'name'
        })
        .populate({
            path: 'warehouse',
            select: 'name'
        })
        .populate({
            path: 'customer',
            select: 'name phone'
        })
        .populate({
            path: 'salesman',
            select: 'name phone'
        })
        .populate({
            path: 'addedBy',
            select: 'name'
        })
        .populate({
            path: 'customerPayment',
            select: 'paymentStatus paidAmount amountLeft'
        })
        .sort({ createdAt: -1 })
        .lean();

        // Return the latest child sale if it exists, otherwise return the parent sale
        return latestChildSale || parentSale;
    }));

    // Enhance sales with additional data
    if (sales && sales.length > 0) {
        const Barcode = require('../models/barcode-model');
        const Variant = require('../models/variant-model');
        const Product = require('../models/product-model');
        
        for (const sale of sales) {
            // Process sale lines to get proper product information
            if (sale.saleLines) {
                for (const saleLine of sale.saleLines) {
                    if (saleLine.variant) {
                        // Check if this is a variant or standalone product
                        const variantDoc = await Variant.findById(saleLine.variant).lean();
                        
                        if (variantDoc) {
                            // It's a variant - get product name and barcode
                            const productDoc = await Product.findById(variantDoc.product).select('name').lean();
                            const barcode = await Barcode.findOne({ variant: saleLine.variant }).select('barcodeNumber').lean();
                            
                            saleLine.productInfo = {
                                name: productDoc?.name || 'Unknown Product',
                                variant: variantDoc.size || variantDoc.design || 'Standard',
                                barcode: barcode?.barcodeNumber || null
                            };
                        } else {
                            // It's a standalone product
                            const productDoc = await Product.findById(saleLine.variant).select('name').lean();
                            const barcode = await Barcode.findOne({ product: saleLine.variant }).select('barcodeNumber').lean();
                            
                            saleLine.productInfo = {
                                name: productDoc?.name || 'Unknown Product',
                                variant: 'Standalone',
                                barcode: barcode?.barcodeNumber || null
                            };
                        }
                        
                        // Remove the original variant reference to save space
                        delete saleLine.variant;
                    }
                }
            }

            // Add virtual saleDate field for backward compatibility
            sale.saleDate = sale.createdAt;

            // Calculate payment status summary
            if (sale.customerPayment && sale.customerPayment.length > 0) {
                const totalPaid = sale.customerPayment.reduce((sum, payment) => sum + (payment.paidAmount || 0), 0);
                const totalAmount = sale.grandTotal || 0;
                const amountLeft = Math.max(0, totalAmount - totalPaid);
                
                sale.paymentSummary = {
                    totalPaid,
                    amountLeft,
                    isFullyPaid: amountLeft === 0,
                    isPartiallyPaid: totalPaid > 0 && amountLeft > 0,
                    isUnpaid: totalPaid === 0
                };
            } else {
                sale.paymentSummary = {
                    totalPaid: 0,
                    amountLeft: sale.grandTotal || 0,
                    isFullyPaid: false,
                    isPartiallyPaid: false,
                    isUnpaid: true
                };
            }
        }
    }

    return {
        sales,
        pagination: {
            totalItems: total,
            currentPage: parsedPage,
            itemsPerPage: parsedLimit,
            totalPages: Math.ceil(total / parsedLimit)
        },
        filters: {
            applied: filter,
            totalResults: total
        }
    };
};

// const calculateSaleTotals = async (saleId) => {
//     const sale = await Sale.findById(saleId)
//         .populate('saleLines.variant', 'price');

//     sale.subTotal = sale.saleLines.reduce(
//         (total, line) => total + (line.quantity * line.variant.price),
//         0
//     );
//     sale.grandTotal = sale.subTotal - sale.discount;
//     await sale.save();
//     return sale;
// };

// const getSalesSummary = async (filter = {}) => {
//     return await Sale.aggregate([
//         { $match: filter },
//         {
//             $group: {
//                 _id: null,
//                 totalSales: { $sum: "$grandTotal" },
//                 totalDiscounts: { $sum: "$discount" },
//                 averageSale: { $avg: "$grandTotal" },
//                 count: { $sum: 1 }
//             }
//         }
//     ]);
// };

// Get sale update history by comparing parent and child sales
const getSaleUpdateHistory = async (parentSaleId) => {
    const parentSale = await Sale.findById(parentSaleId)
        .populate('customer', 'name phone')
        .populate('salesman', 'name phone')
        .populate('branch', 'name')
        .populate('warehouse', 'name')
        .populate('addedBy', 'name')
        .lean();

    if (!parentSale) {
        return null;
    }

    // Get all child sales (updates)
    const childSales = await Sale.find({ parentSale: parentSaleId })
        .populate('customer', 'name phone')
        .populate('salesman', 'name phone')
        .populate('branch', 'name')
        .populate('warehouse', 'name')
        .populate('addedBy', 'name')
        .populate('customerPayment')
        .sort({ createdAt: 1 }) // Chronological order
        .lean();

    return {
        parentSale,
        updateHistory: childSales,
        totalUpdates: childSales.length,
        latestVersion: childSales.length > 0 ? childSales[childSales.length - 1] : parentSale
    };
};

// Compare two sales to show changes
const compareSales = (parentSale, childSale) => {
    const changes = {
        saleLines: [],
        totals: {
            subTotalDifference: childSale.subTotal - parentSale.subTotal,
            grandTotalDifference: childSale.grandTotal - parentSale.grandTotal,
            discountDifference: childSale.discount - parentSale.discount,
            favExtraDiscountDifference: childSale.favExtraDiscount - parentSale.favExtraDiscount,
            gstAmountDifference: childSale.gstAmount - parentSale.gstAmount,
            totalPaidAmountDifference: childSale.totalPaidAmount - parentSale.totalPaidAmount
        },
        summary: {
            itemsAdded: 0,
            itemsRemoved: 0,
            itemsModified: 0,
            itemsUnchanged: 0,
            totalValueChange: childSale.grandTotal - parentSale.grandTotal
        }
    };

    // Create maps for easier comparison
    const parentMap = new Map();
    const childMap = new Map();

    parentSale.saleLines.forEach(line => {
        parentMap.set(line.variant.toString(), line);
    });

    childSale.saleLines.forEach(line => {
        childMap.set(line.variant.toString(), line);
    });

    // Find all unique variants
    const allVariants = new Set([
        ...parentMap.keys(),
        ...childMap.keys()
    ]);

    allVariants.forEach(variantId => {
        const parentLine = parentMap.get(variantId);
        const childLine = childMap.get(variantId);

        let action = 'unchanged';
        let beforeQuantity = 0, afterQuantity = 0;
        let beforePrice = 0, afterPrice = 0;
        let beforeDiscount = 0, afterDiscount = 0;
        let beforeTotal = 0, afterTotal = 0;

        if (parentLine && childLine) {
            // Modified
            beforeQuantity = parentLine.quantity;
            afterQuantity = childLine.quantity;
            beforePrice = parentLine.price;
            afterPrice = childLine.price;
            beforeDiscount = parentLine.discount || 0;
            afterDiscount = childLine.discount || 0;
            beforeTotal = parentLine.total;
            afterTotal = childLine.total;

            if (beforeQuantity !== afterQuantity || 
                beforePrice !== afterPrice || 
                beforeDiscount !== afterDiscount) {
                action = 'modified';
                changes.summary.itemsModified++;
            } else {
                action = 'unchanged';
                changes.summary.itemsUnchanged++;
            }
        } else if (parentLine && !childLine) {
            // Removed
            beforeQuantity = parentLine.quantity;
            beforePrice = parentLine.price;
            beforeDiscount = parentLine.discount || 0;
            beforeTotal = parentLine.total;
            action = 'removed';
            changes.summary.itemsRemoved++;
        } else if (!parentLine && childLine) {
            // Added
            afterQuantity = childLine.quantity;
            afterPrice = childLine.price;
            afterDiscount = childLine.discount || 0;
            afterTotal = childLine.total;
            action = 'added';
            changes.summary.itemsAdded++;
        }

        const quantityDifference = afterQuantity - beforeQuantity;
        const priceDifference = afterPrice - beforePrice;
        const discountDifference = afterDiscount - beforeDiscount;
        const totalDifference = afterTotal - beforeTotal;

        changes.saleLines.push({
            variant: variantId,
            action: action,
            beforeQuantity: beforeQuantity,
            afterQuantity: afterQuantity,
            beforePrice: beforePrice,
            afterPrice: afterPrice,
            beforeDiscount: beforeDiscount,
            afterDiscount: afterDiscount,
            beforeTotal: beforeTotal,
            afterTotal: afterTotal,
            quantityDifference: quantityDifference,
            priceDifference: priceDifference,
            discountDifference: discountDifference,
            totalDifference: totalDifference
        });
    });

    return changes;
};

const SaleServices = {
    createSale,
    getAllSales,
    getAllSalesWithFilters,
    getSaleById,
    updateSaleById,
    deleteSaleById,
    getSalesByFilter,
    getSaleUpdateHistory,
    compareSales
    // calculateSaleTotals,
    // getSalesSummary
};

module.exports = SaleServices;